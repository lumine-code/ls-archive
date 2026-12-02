const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const archive = require("../src/ls-archive");
const path = require("path");

describe("zip files", () => {
  const fixturesRoot = path.join(__dirname, "fixtures");

  describe(".list()", () => {
    describe("when the archive file exists", () => {
      it("returns files in the zip archive", (_test, done) => {
        archive.list(path.join(fixturesRoot, "one-file.zip"), (error, zipPaths) => {
          assert.ifError(error);
          assert.equal(zipPaths.length, 1);
          assert.equal(zipPaths[0].path, "file.txt");
          assert.equal(zipPaths[0].isDirectory(), false);
          assert.equal(zipPaths[0].isFile(), true);
          assert.equal(zipPaths[0].isSymbolicLink(), false);
          done();
        });
      });

      it("returns folders in the zip archive", (_test, done) => {
        archive.list(path.join(fixturesRoot, "one-folder.zip"), (error, zipPaths) => {
          assert.ifError(error);
          assert.equal(zipPaths.length, 1);
          assert.equal(zipPaths[0].path, "folder");
          assert.equal(zipPaths[0].isDirectory(), true);
          assert.equal(zipPaths[0].isFile(), false);
          assert.equal(zipPaths[0].isSymbolicLink(), false);
          done();
        });
      });

      describe("when the tree option is set to true", () => {
        it("returns archive entries nested under their parent directory", (_test, done) => {
          archive.list(path.join(fixturesRoot, "nested.zip"), { tree: true }, (error, tree) => {
            assert.ifError(error);
            assert.equal(tree.length, 2);

            assert.equal(tree[0].getPath(), "d1");
            assert.equal(tree[0].children[0].getName(), "d2");
            assert.equal(tree[0].children[0].children[0].getName(), "d3");
            assert.equal(tree[0].children[0].children[1].getName(), "f1.txt");
            assert.equal(tree[0].children[1].getName(), "d4");
            assert.equal(tree[0].children[2].getName(), "f2.txt");

            assert.equal(tree[1].getPath(), "da");
            assert.equal(tree[1].children[0].getName(), "db");
            assert.equal(tree[1].children[1].getName(), "fa.txt");
            done();
          });
        });
      });
    });

    describe("when the archive path does not exist", () => {
      it("calls back with an error", (_test, done) => {
        archive.list(path.join(fixturesRoot, "not-a-file.zip"), (error) => {
          assert.ok(error.message.length > 0);
          done();
        });
      });
    });

    describe("when the archive path isn't a valid zip file", () => {
      it("calls back with an error", (_test, done) => {
        archive.list(path.join(fixturesRoot, "invalid.zip"), (error) => {
          assert.ok(error.message.length > 0);
          done();
        });
      });
    });
  });

  describe(".readFile()", () => {
    describe("when the path exists in the archive", () => {
      it("calls back with the contents of the given path", (_test, done) => {
        archive.readFile(path.join(fixturesRoot, "one-file.zip"), "file.txt", (error, contents) => {
          assert.ifError(error);
          assert.equal(contents.toString(), "hello\n");
          done();
        });
      });
    });

    describe("when the path does not exist in the archive", () => {
      it("calls back with an error", (_test, done) => {
        archive.readFile(path.join(fixturesRoot, "one-file.zip"), "not-a-file.txt", (error) => {
          assert.ok(error.message.length > 0);
          done();
        });
      });
    });

    describe("when the archive path does not exist", () => {
      it("calls back with an error", (_test, done) => {
        archive.readFile(path.join(fixturesRoot, "not-a-file.zip"), "not-a-file.txt", (error) => {
          assert.ok(error.message.length > 0);
          done();
        });
      });
    });

    describe("when the archive path isn't a valid zip file", () => {
      it("calls back with an error", (_test, done) => {
        archive.readFile(path.join(fixturesRoot, "invalid.zip"), "invalid.txt", (error) => {
          assert.ok(error.message.length > 0);
          done();
        });
      });
    });

    describe("when the path is a folder", () => {
      it("calls back with an error", (_test, done) => {
        archive.readFile(
          path.join(fixturesRoot, "one-folder.zip"),
          `folder${path.sep}`,
          (error) => {
            assert.ok(error.message.length > 0);
            done();
          },
        );
      });
    });

    describe("when the archive contains nested directories", () => {
      it("calls back with the contents of the given path", (_test, done) => {
        archive.readFile(
          path.join(fixturesRoot, "nested.zip"),
          `d1${path.sep}d2${path.sep}f1.txt`,
          (error, contents) => {
            assert.ifError(error);
            assert.equal(contents.toString(), "");
            done();
          },
        );
      });
    });
  });
});
