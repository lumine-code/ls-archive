const archive = require("../src/ls-archive");
const path = require("path");

describe("gzipped tar files", () => {
  let fixturesRoot = null;

  beforeEach(() => (fixturesRoot = path.join(__dirname, "fixtures")));

  describe(".list()", () => {
    describe("when the archive file exists", () => {
      it("returns files in a .tar.gz archive", (done) => {
        archive.list(path.join(fixturesRoot, "one-file.tar.gz"), (error, gzipPaths) => {
          expect(gzipPaths.length).toBe(1);
          expect(gzipPaths[0].path).toBe("file.txt");
          expect(gzipPaths[0].isDirectory()).toBe(false);
          expect(gzipPaths[0].isFile()).toBe(true);
          expect(gzipPaths[0].isSymbolicLink()).toBe(false);
          done();
        });
      });

      it("returns files in a .tgz archive", (done) => {
        archive.list(path.join(fixturesRoot, "one-file.tgz"), (error, gzipPaths) => {
          expect(gzipPaths.length).toBe(1);
          expect(gzipPaths[0].path).toBe("file.txt");
          expect(gzipPaths[0].isDirectory()).toBe(false);
          expect(gzipPaths[0].isFile()).toBe(true);
          expect(gzipPaths[0].isSymbolicLink()).toBe(false);
          done();
        });
      });

      it("returns folders in a .tar.gz archive", (done) => {
        archive.list(path.join(fixturesRoot, "one-folder.tar.gz"), (error, gzipPaths) => {
          expect(gzipPaths.length).toBe(1);
          expect(gzipPaths[0].path).toBe("folder");
          expect(gzipPaths[0].isDirectory()).toBe(true);
          expect(gzipPaths[0].isFile()).toBe(false);
          expect(gzipPaths[0].isSymbolicLink()).toBe(false);
          done();
        });
      });

      it("returns folders in a .tgz archive", (done) => {
        archive.list(path.join(fixturesRoot, "one-folder.tgz"), (error, gzipPaths) => {
          expect(gzipPaths.length).toBe(1);
          expect(gzipPaths[0].path).toBe("folder");
          expect(gzipPaths[0].isDirectory()).toBe(true);
          expect(gzipPaths[0].isFile()).toBe(false);
          expect(gzipPaths[0].isSymbolicLink()).toBe(false);
          done();
        });
      });
    });

    describe("when the archive path does not exist", () => {
      it("calls back with an error", (done) => {
        archive.list(path.join(fixturesRoot, "not-a-file.tar.gz"), (error) => {
          expect(error.message.length).toBeGreaterThan(0);
          done();
        });
      });
    });

    describe("when the archive path isn't a valid gzipped tar file", () => {
      it("calls back with an error", (done) => {
        archive.list(path.join(fixturesRoot, "invalid.tar.gz"), (error) => {
          expect(error.message.length).toBeGreaterThan(0);
          done();
        });
      });
    });

    describe("when the second to last extension isn't .tar", () => {
      it("calls back with an error", (done) => {
        archive.list(path.join(fixturesRoot, "invalid.txt.gz"), (error) => {
          expect(error.message.length).toBeGreaterThan(0);
          done();
        });
      });
    });
  });

  describe(".readFile()", () => {
    describe("when the path exists in the archive", () => {
      it("calls back with the contents from a .tar.gz archive", (done) => {
        archive.readFile(
          path.join(fixturesRoot, "one-file.tar.gz"),
          "file.txt",
          (error, contents) => {
            expect(contents.toString()).toBe("hello\n");
            done();
          },
        );
      });

      it("calls back with the contents from a .tgz archive", (done) => {
        archive.readFile(path.join(fixturesRoot, "one-file.tgz"), "file.txt", (error, contents) => {
          expect(contents.toString()).toBe("hello\n");
          done();
        });
      });
    });

    describe("when the path does not exist in the archive", () => {
      it("calls back with an error", (done) => {
        archive.readFile(path.join(fixturesRoot, "one-file.tar.gz"), "not-a-file.txt", (error) => {
          expect(error.message.length).toBeGreaterThan(0);
          done();
        });
      });
    });

    describe("when the archive path does not exist", () => {
      it("calls back with an error", (done) => {
        archive.readFile(
          path.join(fixturesRoot, "not-a-file.tar.gz"),
          "not-a-file.txt",
          (error) => {
            expect(error.message.length).toBeGreaterThan(0);
            done();
          },
        );
      });
    });

    describe("when the archive path isn't a valid gzipped tar file", () => {
      it("calls back with an error", (done) => {
        archive.readFile(path.join(fixturesRoot, "invalid.tar.gz"), "invalid.txt", (error) => {
          expect(error.message.length).toBeGreaterThan(0);
          done();
        });
      });
    });

    describe("when the second to last extension isn't .tar", () => {
      it("calls back with an error", (done) => {
        archive.readFile(path.join(fixturesRoot, "invalid.txt.gz"), "invalid.txt", (error) => {
          expect(error.message.length).toBeGreaterThan(0);
          done();
        });
      });
    });
  });

  for (const [operation, read] of [
    ["list", (file, callback) => archive.list(file, callback)],
    ["readFile", (file, callback) => archive.readFile(file, "missing.txt", callback)],
  ]) {
    it(`reports a corrupt gzip trailer in ${operation} after the tar end marker`, async () => {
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
      spyOn(fs, "createReadStream").and.returnValue(input);
      spyOn(stream, "PassThrough").and.returnValue(output);
      const decoded = once(output, "data");
      const result = new Promise((resolve) => read(archivePath, resolve));

      input.write(bytes.subarray(0, -8));
      await decoded;
      await setImmediate();
      input.end(trailer);

      const error = await result;
      expect(error instanceof Error).toBe(true);
      expect(error?.code).toBe("Z_DATA_ERROR");
    });
  }

  describe(".readGzip()", () => {
    it("calls back with the string contents of the archive", (done) => {
      archive.readGzip(path.join(fixturesRoot, "file.txt.gz"), (error, contents) => {
        expect(contents.toString()).toBe("hello\n");
        done();
      });
    });

    describe("when the archive path isn't a valid gzipped tar file", () => {
      it("calls back with an error", (done) => {
        archive.readGzip(path.join(fixturesRoot, "invalid.tar.gz"), (error) => {
          expect(error.message.length).toBeGreaterThan(0);
          done();
        });
      });
    });

    describe("when the archive path does not exist", () => {
      it("calls back with an error", (done) => {
        archive.readGzip(path.join(fixturesRoot, "not-a-file.tar.gz"), (error) => {
          expect(error.message.length).toBeGreaterThan(0);
          done();
        });
      });
    });
  });
});
