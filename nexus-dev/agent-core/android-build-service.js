"use strict";

const { buildAndroidProject } = require("./sandbox-build-runner");
const { createDockerSandboxAdapter } = require("./docker-sandbox-adapter");

/**
 * Single entry point for NEXUS's generated Android project -> APK pipeline.
 * Call only after the UI has shown the proposal and received user approval.
 */
function createAndroidBuildService(options = {}) {
  const sandbox = options.sandbox || createDockerSandboxAdapter(options.docker || {});
  if (!sandbox || sandbox.isolated !== true || sandbox.networkAccess !== false) {
    throw new Error("Android build service requires a network-disabled isolated sandbox");
  }

  return Object.freeze({
    async build(proposal, approved) {
      return buildAndroidProject({
        proposal,
        approved: approved === true,
        sandbox,
        limits: options.limits || {}
      });
    }
  });
}

module.exports = { createAndroidBuildService };
