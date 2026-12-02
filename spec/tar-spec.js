const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const archive = require("../src/ls-archive");
const path = require("path");

describe("tar files", () => {
  const fixturesRoot = path.join(__dirname, "fixtures");

  describe(".list()", () => {
    describe("when the archive file exists", () => {
      it("returns files in the tar archive", (_test, done) => {
        archive.list(path.join(fixturesRoot, "one-file.tar"), (error, tarPaths) => {
          assert.ifError(error);
          assert.equal(tarPaths.length, 1);
          assert.equal(tarPaths[0].path, "file.txt");
          assert.equal(tarPaths[0].isDirectory(), false);
          assert.equal(tarPaths[0].isFile(), true);
          assert.equal(tarPaths[0].isSymbolicLink(), false);
          done();
        });
      });

      it("returns folders in the tar archive", (_test, done) => {
        archive.list(path.join(fixturesRoot, "one-folder.tar"), (error, tarPaths) => {
          assert.ifError(error);
          assert.equal(tarPaths.length, 1);
          assert.equal(tarPaths[0].path, "folder");
          assert.equal(tarPaths[0].isDirectory(), true);
          assert.equal(tarPaths[0].isFile(), false);
          assert.equal(tarPaths[0].isSymbolicLink(), false);
          done();
        });
      });

      describe("when the tree option is set to true", () => {
        describe("when the archive has no directory entries", () => {
          it("returns archive entries nested under their parent directory", (_test, done) => {
            archive.list(
              path.join(fixturesRoot, "no-dir-entries.tgz"),
              { tree: true },
              (error, tree) => {
                assert.ifError(error);
                assert.equal(tree.length, 1);
                assert.equal(tree[0].getName(), "package");
                assert.equal(tree[0].getPath(), "package");
                assert.equal(tree[0].children.length, 5);
                assert.equal(tree[0].children[0].getName(), "package.json");
                assert.equal(tree[0].children[0].getPath(), path.join("package", "package.json"));
                assert.equal(tree[0].children[1].getName(), "README.md");
                assert.equal(tree[0].children[1].getPath(), path.join("package", "README.md"));
                assert.equal(tree[0].children[2].getName(), "LICENSE.md");
                assert.equal(tree[0].children[2].getPath(), path.join("package", "LICENSE.md"));
                assert.equal(tree[0].children[3].getName(), "bin");
                assert.equal(tree[0].children[3].getPath(), path.join("package", "bin"));
                assert.equal(tree[0].children[4].children[0].getName(), "lister.js");
                assert.equal(
                  tree[0].children[4].children[0].getPath(),
                  path.join("package", "lib", "lister.js"),
                );
                assert.equal(tree[0].children[4].children[1].getName(), "ls-archive-cli.js");
                assert.equal(
                  tree[0].children[4].children[1].getPath(),
                  path.join("package", "lib", "ls-archive-cli.js"),
                );
                assert.equal(tree[0].children[4].children[2].getName(), "ls-archive.js");
                assert.equal(
                  tree[0].children[4].children[2].getPath(),
                  path.join("package", "lib", "ls-archive.js"),
                );
                assert.equal(tree[0].children[4].children[3].getName(), "reader.js");
                assert.equal(
                  tree[0].children[4].children[3].getPath(),
                  path.join("package", "lib", "reader.js"),
                );
                done();
              },
            );
          });
        });

        describe("when the archive has multiple directories at the root", () => {
          it("returns archive entries nested under their parent directory", (_test, done) => {
            archive.list(path.join(fixturesRoot, "nested.tar"), { tree: true }, (error, tree) => {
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
    });

    describe("when the archive path does not exist", () => {
      it("calls back with an error", (_test, done) => {
        archive.list(path.join(fixturesRoot, "not-a-file.tar"), (error) => {
          assert.ok(error.message.length > 0);
          done();
        });
      });
    });

    describe("when the archive path isn't a valid tar file", () => {
      it("calls back with an error", (_test, done) => {
        archive.list(path.join(fixturesRoot, "invalid.tar"), (error) => {
          assert.ok(error.message.length > 0);
          done();
        });
      });
    });
  });

  describe(".readFile()", () => {
    describe("when the path exists in the archive", () => {
      it("calls back with the contents of the given path", (_test, done) => {
        archive.readFile(path.join(fixturesRoot, "one-file.tar"), "file.txt", (error, contents) => {
          assert.ifError(error);
          assert.equal(contents.toString(), "hello\n");
          done();
        });
      });
    });

    describe("when the path does not exist in the archive", () => {
      it("calls back with an error", (_test, done) => {
        archive.readFile(path.join(fixturesRoot, "one-file.tar"), "not-a-file.txt", (error) => {
          assert.ok(error.message.length > 0);
          done();
        });
      });
    });

    describe("when the archive path does not exist", () => {
      it("calls back with an error", (_test, done) => {
        archive.readFile(path.join(fixturesRoot, "not-a-file.tar"), "not-a-file.txt", (error) => {
          assert.ok(error.message.length > 0);
          done();
        });
      });
    });

    describe("when the archive path isn't a valid tar file", () => {
      it("calls back with an error", (_test, done) => {
        archive.readFile(path.join(fixturesRoot, "invalid.tar"), "invalid.txt", (error) => {
          assert.ok(error.message.length > 0);
          done();
        });
      });
    });

    describe("when the path is a folder", () => {
      it("calls back with an error", (_test, done) => {
        archive.readFile(
          path.join(fixturesRoot, "one-folder.tar"),
          `folder${path.sep}`,
          (error) => {
            assert.ok(error.message.length > 0);
            done();
          },
        );
      });
    });
  });
});
