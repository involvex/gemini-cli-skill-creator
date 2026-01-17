#!/usr/bin/env node

import { execSync } from "child_process";
import { fileURLToPath } from "url";
import chalk from "chalk";
import path from "path";
import fs from "fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type LogType = "info" | "success" | "error" | "warning";

function log(message: string, type: LogType = "info") {
  const colors = {
    info: chalk.blue,
    success: chalk.green,
    error: chalk.red,
    warning: chalk.yellow,
  };

  console.log(colors[type](`[${type.toUpperCase()}] ${message}`));
}

function runCommand(command: string, description: string) {
  try {
    log(`Running: ${description}`);
    execSync(command, { stdio: "inherit", cwd: path.join(__dirname, "..") });
    log(`${description} completed successfully`, "success");
    return true;
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    log(`Failed to ${description.toLowerCase()}: ${errorMessage}`, "error");
    return false;
  }
}

function checkPrerequisites(): boolean {
  log("Checking prerequisites...");

  const nodeVersion = process.version;
  const requiredVersion = "16.0.0";

  if (parseInt(nodeVersion.split(".")[0].slice(1)) < 16) {
    log(
      `Node.js version ${nodeVersion} is below required ${requiredVersion}`,
      "error",
    );
    return false;
  }

  log(`Node.js version: ${nodeVersion}`, "success");
  return true;
}

function installDependencies(): boolean {
  return runCommand("npm install", "install dependencies");
}

function buildProject(): boolean {
  return runCommand("npm run build", "build project");
}

function runTests(): boolean {
  return runCommand("npm test", "run tests");
}

async function verifyInstallation(): Promise<boolean> {
  log("Verifying installation...");

  const distPath = path.join(__dirname, "..", "dist");
  const mainFile = path.join(distPath, "index.js");

  if (!fs.existsSync(distPath)) {
    log("dist directory not found", "error");
    return false;
  }

  if (!fs.existsSync(mainFile)) {
    log("Main compiled file not found", "error");
    return false;
  }

  // Try to import the module
  try {
    await import(mainFile);
    log("Module can be imported successfully", "success");
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    log(`Failed to import module: ${errorMessage}`, "error");
    return false;
  }

  return true;
}

function checkGeminiCLI(): boolean {
  try {
    execSync("gemini --version", { stdio: "pipe" });
    log("Gemini CLI is installed", "success");
    return true;
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    log("Gemini CLI is not installed or not in PATH", "warning");
    log(
      `Please install Gemini CLI and ensure it's in your PATH. Error: ${errorMessage}`,
      "warning",
    );
    return false;
  }
}

async function main(): Promise<void> {
  log("Starting Gemini CLI Skill Creator installation and verification");

  const steps = [
    { name: "Prerequisites check", func: checkPrerequisites },
    { name: "Dependencies installation", func: installDependencies },
    { name: "Project build", func: buildProject },
    { name: "Tests execution", func: runTests },
    { name: "Installation verification", func: verifyInstallation },
    { name: "Gemini CLI check", func: checkGeminiCLI },
  ];

  let allPassed = true;

  for (const step of steps) {
    if (!step.func()) {
      allPassed = false;
      if (step.name === "Prerequisites check") {
        log(
          "Installation cannot continue due to failed prerequisites",
          "error",
        );
        process.exit(1);
      }
    }
  }

  if (allPassed) {
    log("Installation and verification completed successfully!", "success");
    log("You can now use the skill creator extension.", "success");
    log('Run "skill-creator --help" to see available commands.', "info");
  } else {
    log(
      "Installation completed with some issues. Please check the output above.",
      "warning",
    );
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(error => {
    log(`Installation failed: ${error.message}`, "error");
    process.exit(1);
  });
}

export {
  main,
  checkPrerequisites,
  installDependencies,
  buildProject,
  runTests,
  verifyInstallation,
  checkGeminiCLI,
};
