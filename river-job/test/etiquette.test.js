"use strict";

const fs = require("fs");
const path = require("path");
describe("GitHub Actions poll schedule", () => {
  const workflow = fs.readFileSync(path.join(__dirname, "..", "..", ".github", "workflows", "river.yml"), "utf8");

  it("runs at most once an hour and does not publish when the build fails", () => {
    expect(workflow).toMatch(/cron:\s*"17 \* \* \* \*"/);
    expect(workflow).toContain("cancel-in-progress: false");
    expect(workflow).toContain("needs: build");
    expect(workflow).not.toMatch(/secrets\./);
  });
});
