const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const archive = require("../src/ls-archive");
const path = require("path");

describe("bzipped tar files", () => {
  const fixturesRoot = path.join(__dirname, "fixtures");

  describe(".list()", () => {
    describe("when the archive file exists", () => {
      it("returns files in a .tar.bz2 archive", (_test, done) => {
        archive.list(path.join(fixturesRoot, "one-file.tar.bz2"), (error, bzipPaths) => {
          assert.ifError(error);
          assert.equal(bzipPaths.length, 1);
          assert.equal(bzipPaths[0].path, "file.txt");
          assert.equal(bzipPaths[0].isDirectory(), false);
          assert.equal(bzipPaths[0].isFile(), true);
          assert.equal(bzipPaths[0].isSymbolicLink(), false);
          done();
        });
      });

      it("returns files in a .tbz archive", (_test, done) => {
        archive.list(path.join(fixturesRoot, "one-file.tbz"), (error, bzipPaths) => {
          assert.ifError(error);
          assert.equal(bzipPaths.length, 1);
          assert.equal(bzipPaths[0].path, "file.txt");
          assert.equal(bzipPaths[0].isDirectory(), false);
          assert.equal(bzipPaths[0].isFile(), true);
          assert.equal(bzipPaths[0].isSymbolicLink(), false);
          done();
        });
      });

      it("returns files in a .tbz2 archive", (_test, done) => {
        archive.list(path.join(fixturesRoot, "one-file.tbz2"), (error, bzipPaths) => {
          assert.ifError(error);
          assert.equal(bzipPaths.length, 1);
          assert.equal(bzipPaths[0].path, "file.txt");
          assert.equal(bzipPaths[0].isDirectory(), false);
          assert.equal(bzipPaths[0].isFile(), true);
          assert.equal(bzipPaths[0].isSymbolicLink(), false);
          done();
        });
      });

      it("returns folders in a .tar.bz2 archive", (_test, done) => {
        archive.list(path.join(fixturesRoot, "one-folder.tar.bz2"), (error, bzipPaths) => {
          assert.ifError(error);
          assert.equal(bzipPaths.length, 1);
          assert.equal(bzipPaths[0].path, "folder");
          assert.equal(bzipPaths[0].isDirectory(), true);
          assert.equal(bzipPaths[0].isFile(), false);
          assert.equal(bzipPaths[0].isSymbolicLink(), false);
          done();
        });
      });

      it("returns folders in a .tbz archive", (_test, done) => {
        archive.list(path.join(fixturesRoot, "one-folder.tbz"), (error, bzipPaths) => {
          assert.ifError(error);
          assert.equal(bzipPaths.length, 1);
          assert.equal(bzipPaths[0].path, "folder");
          assert.equal(bzipPaths[0].isDirectory(), true);
          assert.equal(bzipPaths[0].isFile(), false);
          assert.equal(bzipPaths[0].isSymbolicLink(), false);
          done();
        });
      });

      it("returns folders in a .tbz2 archive", (_test, done) => {
        archive.list(path.join(fixturesRoot, "one-folder.tbz2"), (error, bzipPaths) => {
          assert.ifError(error);
          assert.equal(bzipPaths.length, 1);
          assert.equal(bzipPaths[0].path, "folder");
          assert.equal(bzipPaths[0].isDirectory(), true);
          assert.equal(bzipPaths[0].isFile(), false);
          assert.equal(bzipPaths[0].isSymbolicLink(), false);
          done();
        });
      });
    });

    describe("when the archive path does not exist", () => {
      it("calls back with an error", (_test, done) => {
        archive.list(path.join(fixturesRoot, "not-a-file.tar.bz2"), (error) => {
          assert.ok(error.message.length > 0);
          done();
        });
      });
    });

    describe("when the archive path isn't a valid bzipped tar file", () => {
      it("calls back with an error", (_test, done) => {
        archive.list(path.join(fixturesRoot, "invalid.tar.bz2"), (error) => {
          assert.ok(error.message.length > 0);
          done();
        });
      });
    });

    describe("when the second to last extension isn't .tar", () => {
      it("calls back with an error", (_test, done) => {
        archive.list(path.join(fixturesRoot, "invalid.txt.bz2"), (error) => {
          assert.ok(error.message.length > 0);
          done();
        });
      });
    });
  });

  describe(".readFile()", () => {
    describe("when the path exists in the archive", () => {
      it("calls back with the contents from a .tar.bz2 archive", (_test, done) => {
        archive.readFile(
          path.join(fixturesRoot, "one-file.tar.bz2"),
          "file.txt",
          (error, contents) => {
            assert.ifError(error);
            assert.equal(contents.toString(), "hello\n");
            done();
          },
        );
      });

      it("calls back with the contents from a .tbz archive", (_test, done) => {
        archive.readFile(path.join(fixturesRoot, "one-file.tbz"), "file.txt", (error, contents) => {
          assert.ifError(error);
          assert.equal(contents.toString(), "hello\n");
          done();
        });
      });

      it("calls back with the contents from a .tbz2 archive", (_test, done) => {
        archive.readFile(
          path.join(fixturesRoot, "one-file.tbz2"),
          "file.txt",
          (error, contents) => {
            assert.ifError(error);
            assert.equal(contents.toString(), "hello\n");
            done();
          },
        );
      });

      it("returns the selected file and closes Bzip2 input before end of file", async (test) => {
        const fs = require("node:fs");
        const { PassThrough } = require("node:stream");
        const { once } = require("node:events");
        const archivePath = path.join(fixturesRoot, "one-file.tar.bz2");
        const bytes = fs.readFileSync(archivePath);
        const input = new PassThrough();
        const closed = once(input, "close");
        test.mock.method(fs, "createReadStream", () => input);
        const { promise: result, resolve } = Promise.withResolvers();
        const callback = test.mock.fn((...args) => resolve(args));
        assert.equal(archive.readFile(archivePath, "file.txt", callback), undefined);

        // The decoder waits for 256 KiB of input before starting an open stream.
        input.write(Buffer.concat(Array(Math.ceil((256 * 1024) / bytes.length)).fill(bytes)));
        const [error, contents] = await result;
        await closed;
        assert.equal(error, null);
        assert.deepEqual(contents, Buffer.from("hello\n"));
        assert.equal(callback.mock.callCount(), 1);
      });
    });

    describe("when the path does not exist in the archive", () => {
      it("calls back with an error", (_test, done) => {
        archive.readFile(path.join(fixturesRoot, "one-file.tar.bz2"), "not-a-file.txt", (error) => {
          assert.ok(error.message.length > 0);
          done();
        });
      });
    });

    describe("when the archive path does not exist", () => {
      it("calls back with an error", (_test, done) => {
        archive.readFile(
          path.join(fixturesRoot, "not-a-file.tar.bz2"),
          "not-a-file.txt",
          (error) => {
            assert.ok(error.message.length > 0);
            done();
          },
        );
      });
    });

    describe("when the archive path isn't a valid bzipped tar file", () => {
      it("calls back with an error", (_test, done) => {
        archive.readFile(path.join(fixturesRoot, "invalid.tar.bz2"), "invalid.txt", (error) => {
          assert.ok(error.message.length > 0);
          done();
        });
      });
    });

    describe("when the second to last extension isn't .tar", () => {
      it("calls back with an error", (_test, done) => {
        archive.readFile(path.join(fixturesRoot, "invalid.txt.bz2"), "invalid.txt", (error) => {
          assert.ok(error.message.length > 0);
          done();
        });
      });
    });
  });

  describe(".readBzip()", () => {
    it("closes the archive input when decoding is cancelled during a read", (test, done) => {
      const fs = require("node:fs");
      const { Readable } = require("node:stream");
      let output;
      const input = new Readable({
        read() {
          setImmediate(() => output.destroy());
        },
      });
      test.mock.method(fs, "createReadStream", () => input);

      output = archive.readBzip(path.join(fixturesRoot, "file.txt.bz2"), (error) => {
        done(error ?? new Error("Cancellation unexpectedly called back"));
      });
      output.once("close", () => {
        assert.equal(input.destroyed, true);
        done();
      });
    });

    it("calls back with the string contents of the archive", (_test, done) => {
      archive.readBzip(path.join(fixturesRoot, "file.txt.bz2"), (error, contents) => {
        assert.ifError(error);
        assert.equal(contents.toString(), "hello\n");
        done();
      });
    });

    describe("when the archive path isn't a valid bzipped tar file", () => {
      it("calls back with an error", (_test, done) => {
        archive.readBzip(path.join(fixturesRoot, "invalid.tar.bz2"), (error) => {
          assert.ok(error.message.length > 0);
          done();
        });
      });
    });

    describe("when the archive path does not exist", () => {
      it("calls back with an error", (_test, done) => {
        archive.readBzip(path.join(fixturesRoot, "not-a-file.tar.bz2"), (error) => {
          assert.ok(error.message.length > 0);
          done();
        });
      });
    });
  });
});
