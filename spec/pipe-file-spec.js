const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Writable } = require("node:stream");
const { setImmediate } = require("node:timers/promises");
const { test } = require("node:test");
const tar = require("tar");
const yauzl = require("yauzl");
const archive = require("../src/ls-archive");

for (const name of ["one-file.zip", "one-file.tar", "one-file.tar.gz", "one-file.tar.bz2"]) {
  test(`piping ${name} delivers the same bytes as readFile`, async () => {
    const archivePath = path.join(__dirname, "fixtures", name);
    const chunks = [];
    const output = new Writable({
      write(bytes, _encoding, done) {
        chunks.push(bytes);
        done();
      },
    });
    await archive.pipeFile(archivePath, "file.txt", output);
    const buffered = await new Promise((resolve, reject) => {
      archive.readFile(archivePath, "file.txt", (error, bytes) =>
        error ? reject(error) : resolve(bytes),
      );
    });
    assert.deepEqual(Buffer.concat(chunks), buffered);
    assert.equal(buffered.toString(), "hello\n");
  });
}

test("a missing ZIP entry rejects and closes the destination", async () => {
  const archivePath = path.join(__dirname, "fixtures", "one-file.zip");
  const output = new Writable({ write: () => assert.fail("A missing entry must not write bytes") });
  await assert.rejects(archive.pipeFile(archivePath, "missing.txt", output), /does not exist/);
  assert.equal(output.destroyed, true);
});

test("a failed destination releases the ZIP descriptor", async (t) => {
  const archivePath = path.join(__dirname, "fixtures", "one-file.zip");
  const closed = Promise.withResolvers();
  const openPromise = yauzl.openPromise;
  t.mock.method(yauzl, "openPromise", async (...args) => {
    const zip = await openPromise(...args);
    zip.once("close", closed.resolve);
    return zip;
  });
  const failure = new Error("Write failed");
  const output = new Writable({
    write(_bytes, _encoding, done) {
      done(failure);
    },
  });
  await assert.rejects(
    archive.pipeFile(archivePath, "file.txt", output),
    (error) => error === failure,
  );
  await closed.promise;
});

test("piping a large TAR respects backpressure and closes its read and write streams on abort", async (t) => {
  const directory = await fs.promises.mkdtemp(path.join(os.tmpdir(), "archive-pipe-"));
  t.after(() => fs.promises.rm(directory, { recursive: true, force: true }));
  const archivePath = path.join(directory, "payload.tar");
  const size = 4 * 1024 * 1024;
  await fs.promises.writeFile(path.join(directory, "payload.bin"), Buffer.alloc(size, 37));
  await tar.create({ cwd: directory, file: archivePath }, ["payload.bin"]);

  const createReadStream = fs.createReadStream;
  let input;
  t.mock.method(fs, "createReadStream", (...args) => {
    const stream = createReadStream(...args);
    if (args[0] === archivePath) input = stream;
    return stream;
  });
  const firstWrite = Promise.withResolvers();
  let resume;
  const output = new Writable({
    highWaterMark: 1,
    write(bytes, _encoding, done) {
      resume = done;
      firstWrite.resolve(bytes.length);
    },
  });
  const controller = new AbortController();
  const rejected = assert.rejects(
    archive.pipeFile(archivePath, "payload.bin", output, { signal: controller.signal }),
    { name: "AbortError" },
  );
  try {
    assert.ok((await firstWrite.promise) < size);
    await setImmediate();
    assert.ok(input.bytesRead < size);
    const closed = new Promise((resolve) => input.once("close", resolve));
    controller.abort();
    await rejected;
    await closed;
    assert.equal(output.destroyed, true);
  } finally {
    controller.abort();
    resume?.();
  }
});
