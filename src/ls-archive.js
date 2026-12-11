const fs = require("fs");
const path = require("path");

class ArchiveEntry {
  constructor(path1, type) {
    this.path = path1;
    this.type = type;
    if (this.isDirectory()) {
      this.children = [];
    }
  }

  add(entry) {
    if (!this.isParentOf(entry)) {
      return false;
    }
    let segments = entry
      .getPath()
      .substring(this.getPath().length + 1)
      .split(path.sep);
    if (segments.length === 0) {
      return false;
    }
    if (segments.length === 1) {
      this.children.push(entry);
      return true;
    } else {
      let name = segments[0];
      let child = findEntryWithName(this.children, name);
      if (child == null) {
        child = new ArchiveEntry(`${this.getPath()}${path.sep}${name}`, "Directory");
        this.children.push(child);
      }
      if (child.isDirectory()) {
        return child.add(entry);
      } else {
        return false;
      }
    }
  }

  isParentOf(entry) {
    return this.isDirectory() && entry.getPath().indexOf(`${this.getPath()}${path.sep}`) === 0;
  }

  getPath() {
    return this.path;
  }

  getName() {
    return this.name != null ? this.name : (this.name = path.basename(this.path));
  }

  isFile() {
    return this.type === "File";
  }

  isDirectory() {
    return this.type === "Directory";
  }

  isSymbolicLink() {
    return this.type === "SymbolicLink";
  }

  toString() {
    return this.getPath();
  }
}

function findEntryWithName(entries, name) {
  for (let i = 0; i < entries.length; i++) {
    let entry = entries[i];
    if (name === entry.getName()) {
      return entry;
    }
  }
}

function convertToTree(entries) {
  let rootEntries = [];

  for (let i = 0; i < entries.length; i++) {
    let entry = entries[i];
    let segments = entry.getPath().split(path.sep);

    if (segments.length === 1) {
      rootEntries.push(entry);
    } else {
      let name = segments[0];
      let parent = findEntryWithName(rootEntries, name);
      if (parent == null) {
        parent = new ArchiveEntry(name, "Directory");
        rootEntries.push(parent);
      }
      parent.add(entry);
    }
  }
  return rootEntries;
}

function wrapCallback(cb) {
  let called = false;

  return function (error, data) {
    if (!called) {
      if (error != null && !(error instanceof Error)) {
        error = new Error(error);
      }
      called = true;
      return cb(error, data);
    }
  };
}

function listZip(archivePath, options, callback) {
  const yauzl = require("yauzl");
  let entries = [];
  return yauzl.open(
    archivePath,
    {
      lazyEntries: true,
    },
    function (error, zipFile) {
      if (error) {
        return callback(error);
      }
      zipFile.readEntry();
      zipFile.on("error", callback);
      zipFile.on("entry", function (entry) {
        var entryPath, entryType;
        if (entry.fileName.slice(-1) === "/") {
          entryPath = entry.fileName.slice(0, -1);
          entryType = "Directory";
        } else {
          entryPath = entry.fileName;
          entryType = "File";
        }
        entryPath = entryPath.replace(/\//g, path.sep);
        entries.push(new ArchiveEntry(entryPath, entryType));
        return zipFile.readEntry();
      });
      return zipFile.on("end", function () {
        if (options.tree) {
          entries = convertToTree(entries);
        }
        return callback(null, entries);
      });
    },
  );
}

function listGzip(archivePath, options, callback) {
  return listTarStream(openGzip(archivePath), options, callback);
}

function openGzip(archivePath) {
  return openCompressedTar(archivePath, require("node:zlib").createGunzip());
}

function openBzip(archivePath) {
  return openCompressedTar(archivePath, require("@ckirby/unbzip2-multistream"));
}

function openCompressedTar(archivePath, decoder) {
  const { PassThrough, pipeline } = require("node:stream");
  const input = fs.createReadStream(archivePath);
  const output = new PassThrough();
  // Closing the destination must also release a pending read in the decoder.
  output.once("close", () => input.destroy());
  return pipeline(input, decoder, output, () => {});
}

function listBzip(archivePath, options, callback) {
  return listTarStream(openBzip(archivePath), options, callback);
}

function listTar(archivePath, options, callback) {
  return listTarStream(fs.createReadStream(archivePath), options, callback);
}

async function* readTarEntries(input) {
  const { entries } = require("tar");
  const { finished } = require("node:stream/promises");
  try {
    yield* entries(input.iterator({ destroyOnReturn: false }), { strict: true });
    // The tar end marker can arrive before the decoder validates its trailer.
    const complete = finished(input, { cleanup: true });
    input.resume();
    await complete;
  } finally {
    input.destroy();
  }
}

async function listTarStream(inputStream, options, callback) {
  const entries = [];
  try {
    for await (const entry of readTarEntries(inputStream)) {
      const entryPath = entry.path.replace(/\/$/, "").replace(/\//g, path.sep);
      entries.push(new ArchiveEntry(entryPath, entry.type));
    }
  } catch (error) {
    return callback(error);
  }
  return callback(null, options.tree ? convertToTree(entries) : entries);
}

async function* readZipFile(archivePath, filePath, signal) {
  const { once } = require("node:events");
  const { addAbortSignal } = require("node:stream");
  const { openPromise } = require("yauzl");
  const zipFile = await openPromise(archivePath, { autoClose: false });
  const closed = once(zipFile, "close");
  // The iterator can report a ZIP error before we join the close waiter.
  void closed.catch(() => {});
  try {
    signal?.throwIfAborted();
    let selected;
    for await (const entry of zipFile.eachEntry()) {
      signal?.throwIfAborted();
      if (filePath !== entry.fileName.replace(/\//g, path.sep)) continue;
      selected = entry;
      break;
    }
    signal?.throwIfAborted();
    if (!selected) return;
    if (filePath.endsWith(path.sep)) {
      throw new Error(`${filePath} is not a normal file in the archive: ${archivePath}`);
    }
    const stream = await zipFile.openReadStreamPromise(selected);
    try {
      if (signal) addAbortSignal(signal, stream);
      yield stream;
    } finally {
      stream.destroy();
    }
  } finally {
    zipFile.close();
    await closed;
  }
}

async function* readTarFile(input, archivePath, filePath, signal) {
  if (signal) require("node:stream").addAbortSignal(signal, input);
  for await (const entry of readTarEntries(input)) {
    signal?.throwIfAborted();
    if (filePath !== entry.path.replace(/\//g, path.sep)) continue;
    if (entry.type !== "File") {
      throw new Error(`${filePath} is not a normal file in the archive: ${archivePath}`);
    }
    yield entry.body;
    return;
  }
}

async function* readFileChunks(archivePath, filePath, signal) {
  signal?.throwIfAborted();
  let entries;
  if (isZipPath(archivePath)) {
    entries = readZipFile(archivePath, filePath, signal);
  } else {
    let input;
    if (isTarPath(archivePath)) input = fs.createReadStream(archivePath);
    else if (isGzipPath(archivePath)) input = openGzip(archivePath);
    else if (isBzipPath(archivePath)) input = openBzip(archivePath);
    else throw new Error(`'${path.extname(archivePath)}' files are not supported`);
    entries = readTarFile(input, archivePath, filePath, signal);
  }
  for await (const body of entries) {
    yield* body;
    return;
  }
  signal?.throwIfAborted();
  throw new Error(`${filePath} does not exist in the archive: ${archivePath}`);
}

function isTarPath(archivePath) {
  return path.extname(archivePath).toLowerCase() === ".tar";
}

function isZipPath(archivePath) {
  let ext = path.extname(archivePath).toLowerCase();
  let exts = [".epub", ".jar", ".love", ".war", ".zip", ".egg", ".whl", ".xpi", ".nupkg"];
  return exts.includes(ext);
}

function isGzipPath(archivePath) {
  const classificationPath = archivePath.toLowerCase();
  return (
    path.extname(classificationPath) === ".tgz" ||
    path.extname(path.basename(classificationPath, ".gz")) === ".tar"
  );
}

function isBzipPath(archivePath) {
  const classificationPath = archivePath.toLowerCase();
  return (
    path.extname(classificationPath) === ".tbz" ||
    path.extname(classificationPath) === ".tbz2" ||
    path.extname(path.basename(classificationPath, ".bz2")) === ".tar"
  );
}

module.exports = {
  isPathSupported: function (archivePath) {
    if (!archivePath) {
      return false;
    }
    return (
      isTarPath(archivePath) ||
      isZipPath(archivePath) ||
      isGzipPath(archivePath) ||
      isBzipPath(archivePath)
    );
  },
  list: function (archivePath, options = {}, callback) {
    if (typeof options === "function") {
      callback = options;
      options = {};
    }
    if (isTarPath(archivePath)) {
      listTar(archivePath, options, wrapCallback(callback));
    } else if (isGzipPath(archivePath)) {
      listGzip(archivePath, options, wrapCallback(callback));
    } else if (isBzipPath(archivePath)) {
      listBzip(archivePath, options, wrapCallback(callback));
    } else if (isZipPath(archivePath)) {
      listZip(archivePath, options, wrapCallback(callback));
    } else {
      callback(new Error(`'${path.extname(archivePath)}' files are not supported`));
    }
    return void 0;
  },
  readFile: function (archivePath, filePath, callback) {
    if (!module.exports.isPathSupported(archivePath)) {
      callback(new Error(`'${path.extname(archivePath)}' files are not supported`));
      return;
    }
    const { buffer } = require("node:stream/consumers");
    const finish = wrapCallback(callback);
    void buffer(readFileChunks(archivePath, filePath)).then(
      (contents) => finish(null, contents),
      finish,
    );
  },
  pipeFile(archivePath, filePath, destination, { signal } = {}) {
    const { pipeline } = require("node:stream/promises");
    return pipeline(({ signal }) => readFileChunks(archivePath, filePath, signal), destination, {
      signal,
    });
  },
  readGzip: function (gzipArchivePath, callback) {
    callback = wrapCallback(callback);
    const zlib = require("zlib");
    let fileStream = fs.createReadStream(gzipArchivePath);
    fileStream.on("error", callback);
    let gzipStream = fileStream.pipe(zlib.createGunzip());
    gzipStream.on("error", callback);
    let chunks = [];

    gzipStream.on("data", function (chunk) {
      return chunks.push(chunk);
    });
    return gzipStream.on("end", function () {
      return callback(null, Buffer.concat(chunks));
    });
  },
  readBzip: function (bzipArchivePath, callback) {
    callback = wrapCallback(callback);
    const bzipStream = openBzip(bzipArchivePath);
    bzipStream.on("error", callback);
    let chunks = [];
    bzipStream.on("data", function (chunk) {
      return chunks.push(chunk);
    });
    return bzipStream.on("end", function () {
      return callback(null, Buffer.concat(chunks));
    });
  },
};
