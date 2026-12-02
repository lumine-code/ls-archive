const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const archive = require("../src/ls-archive");
const path = require("path");

describe("gzipped tar files", () => {
  const fixturesRoot = path.join(__dirname, "fixtures");

  describe(".list()", () => {
    describe("when the archive file exists", () => {
      it("returns files in a .tar.gz archive", (_test, done) => {
        archive.list(path.join(fixturesRoot, "one-file.tar.gz"), (error, gzipPaths) => {
          assert.ifError(error);
          assert.equal(gzipPaths.length, 1);
          assert.equal(gzipPaths[0].path, "file.txt");
          assert.equal(gzipPaths[0].isDirectory(), false);
          assert.equal(gzipPaths[0].isFile(), true);
          assert.equal(gzipPaths[0].isSymbolicLink(), false);
          done();
        });
      });

      it("returns files in a .tgz archive", (_test, done) => {
        archive.list(path.join(fixturesRoot, "one-file.tgz"), (error, gzipPaths) => {
          assert.ifError(error);
          assert.equal(gzipPaths.length, 1);
          assert.equal(gzipPaths[0].path, "file.txt");
          assert.equal(gzipPaths[0].isDirectory(), false);
          assert.equal(gzipPaths[0].isFile(), true);
          assert.equal(gzipPaths[0].isSymbolicLink(), false);
          done();
        });
      });

      it("returns folders in a .tar.gz archive", (_test, done) => {
        archive.list(path.join(fixturesRoot, "one-folder.tar.gz"), (error, gzipPaths) => {
          assert.ifError(error);
          assert.equal(gzipPaths.length, 1);
          assert.equal(gzipPaths[0].path, "folder");
          assert.equal(gzipPaths[0].isDirectory(), true);
          assert.equal(gzipPaths[0].isFile(), false);
          assert.equal(gzipPaths[0].isSymbolicLink(), false);
          done();
        });
      });

      it("returns folders in a .tgz archive", (_test, done) => {
        archive.list(path.join(fixturesRoot, "one-folder.tgz"), (error, gzipPaths) => {
          assert.ifError(error);
          assert.equal(gzipPaths.length, 1);
          assert.equal(gzipPaths[0].path, "folder");
          assert.equal(gzipPaths[0].isDirectory(), true);
          assert.equal(gzipPaths[0].isFile(), false);
          assert.equal(gzipPaths[0].isSymbolicLink(), false);
          done();
        });
      });
    });

    describe("when the archive path does not exist", () => {
      it("calls back with an error", (_test, done) => {
        archive.list(path.join(fixturesRoot, "not-a-file.tar.gz"), (error) => {
          assert.ok(error.message.length > 0);
          done();
        });
      });
    });

    describe("when the archive path isn't a valid gzipped tar file", () => {
      it("calls back with an error", (_test, done) => {
        archive.list(path.join(fixturesRoot, "invalid.tar.gz"), (error) => {
          assert.ok(error.message.length > 0);
          done();
        });
      });
    });

    describe("when the second to last extension isn't .tar", () => {
      it("calls back with an error", (_test, done) => {
        archive.list(path.join(fixturesRoot, "invalid.txt.gz"), (error) => {
          assert.ok(error.message.length > 0);
          done();
        });
      });
    });
  });

  describe(".readFile()", () => {
    describe("when the path exists in the archive", () => {
      it("calls back with the contents from a .tar.gz archive", (_test, done) => {
        archive.readFile(
          path.join(fixturesRoot, "one-file.tar.gz"),
          "file.txt",
          (error, contents) => {
            assert.ifError(error);
            assert.equal(contents.toString(), "hello\n");
            done();
          },
        );
      });

      it("calls back with the contents from a .tgz archive", (_test, done) => {
        archive.readFile(path.join(fixturesRoot, "one-file.tgz"), "file.txt", (error, contents) => {
          assert.ifError(error);
          assert.equal(contents.toString(), "hello\n");
          done();
        });
      });
    });

    describe("when the path does not exist in the archive", () => {
      it("calls back with an error", (_test, done) => {
        archive.readFile(path.join(fixturesRoot, "one-file.tar.gz"), "not-a-file.txt", (error) => {
          assert.ok(error.message.length > 0);
          done();
        });
      });
    });

    describe("when the archive path does not exist", () => {
      it("calls back with an error", (_test, done) => {
        archive.readFile(
          path.join(fixturesRoot, "not-a-file.tar.gz"),
          "not-a-file.txt",
          (error) => {
            assert.ok(error.message.length > 0);
            done();
          },
        );
      });
    });

    describe("when the archive path isn't a valid gzipped tar file", () => {
      it("calls back with an error", (_test, done) => {
        archive.readFile(path.join(fixturesRoot, "invalid.tar.gz"), "invalid.txt", (error) => {
          assert.ok(error.message.length > 0);
          done();
        });
      });
    });

    describe("when the second to last extension isn't .tar", () => {
      it("calls back with an error", (_test, done) => {
        archive.readFile(path.join(fixturesRoot, "invalid.txt.gz"), "invalid.txt", (error) => {
          assert.ok(error.message.length > 0);
          done();
        });
      });
    });
  });

  for (const [operation, read] of [
    ["list", (file, callback) => archive.list(file, callback)],
    ["readFile", (file, callback) => archive.readFile(file, "missing.txt", callback)],
  ]) {
    it(`reports a corrupt gzip trailer in ${operation} after the tar end marker`, async (test) => {
      const fs = require("node:fs");
      const stream = require("node:stream");
      const { once } = require("node:events");
      const { setImmediate } = require("node:timers/promises");
      const archivePath = path.join(fixturesRoot, "one-file.tar.gz");
      const bytes = fs.readFileSync(archivePath);
      const trailer = Buffer.from(bytes.subarray(-8));
      trailer[0] ^= 0x80;

      const input = new stream.PassThrough();
      const output = new stream.PassThrough();
      test.mock.method(fs, "createReadStream", () => input);
      test.mock.method(stream, "PassThrough", function () {
        return output;
      });
      const decoded = once(output, "data");
      const result = new Promise((resolve) => read(archivePath, resolve));

      input.write(bytes.subarray(0, -8));
      await decoded;
      await setImmediate();
      input.end(trailer);

      const error = await result;
      assert.equal(error instanceof Error, true);
      assert.equal(error?.code, "Z_DATA_ERROR");
    });
  }

  describe(".readGzip()", () => {
    it("calls back with the string contents of the archive", (_test, done) => {
      archive.readGzip(path.join(fixturesRoot, "file.txt.gz"), (error, contents) => {
        assert.ifError(error);
        assert.equal(contents.toString(), "hello\n");
        done();
      });
    });

    describe("when the archive path isn't a valid gzipped tar file", () => {
      it("calls back with an error", (_test, done) => {
        archive.readGzip(path.join(fixturesRoot, "invalid.tar.gz"), (error) => {
          assert.ok(error.message.length > 0);
          done();
        });
      });
    });

    describe("when the archive path does not exist", () => {
      it("calls back with an error", (_test, done) => {
        archive.readGzip(path.join(fixturesRoot, "not-a-file.tar.gz"), (error) => {
          assert.ok(error.message.length > 0);
          done();
        });
      });
    });
  });
});
