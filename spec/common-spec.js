const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const archive = require("../src/ls-archive");
const path = require("path");

describe("Common behavior", () => {
  describe(".list()", () => {
    it("calls back with an error for unsupported extensions", (_test, done) => {
      archive.list(path.join("tmp", "file.txt"), (error) => {
        assert.notEqual(error, null);
        assert.notEqual(error.message, null);
        done();
      });
    });

    it("returns undefined", () => {
      assert.equal(
        archive.list(path.join("tmp", "file.zip"), () => {}),
        undefined,
      );
    });
  });

  describe(".readFile()", () => {
    it("calls back with an error for unsupported extensions", (_test, done) => {
      archive.readFile(path.join("tmp", "file.txt"), "file.txt", (error) => {
        assert.notEqual(error, null);
        assert.notEqual(error.message, null);
        done();
      });
    });

    it("returns undefined", () => {
      assert.equal(
        archive.readFile(path.join("tmp", "file.txt"), "file.txt", () => {}),
        undefined,
      );
    });
  });

  describe(".isPathSupported()", () => {
    it("returns true for supported path extensions", () => {
      assert.equal(archive.isPathSupported(`${path.sep}a.epub`), true);
      assert.equal(archive.isPathSupported(`${path.sep}a.zip`), true);
      assert.equal(archive.isPathSupported(`${path.sep}a.jar`), true);
      assert.equal(archive.isPathSupported(`${path.sep}a.war`), true);
      assert.equal(archive.isPathSupported(`${path.sep}a.tar`), true);
      assert.equal(archive.isPathSupported(`${path.sep}a.tgz`), true);
      assert.equal(archive.isPathSupported(`${path.sep}a.tar.gz`), true);
      assert.equal(archive.isPathSupported(`${path.sep}a.whl`), true);
      assert.equal(archive.isPathSupported(`${path.sep}a.egg`), true);
      assert.equal(archive.isPathSupported(`${path.sep}a.xpi`), true);
      assert.equal(archive.isPathSupported(`${path.sep}a.nupkg`), true);
      assert.equal(archive.isPathSupported(`${path.sep}a.bar.gz`), false);
      assert.equal(archive.isPathSupported(`${path.sep}a.txt`), false);
      assert.equal(archive.isPathSupported(`${path.sep}`), false);
      assert.equal(archive.isPathSupported(""), false);
      assert.equal(archive.isPathSupported(null), false);
      assert.equal(archive.isPathSupported(), false);
    });
  });
});
