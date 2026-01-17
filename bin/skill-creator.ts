#!/usr/bin/env node

import {
  name,
  version,
  bin,
  author,
  sponsor,
  repository,
} from "../package.json";
import SkillCreatorExtension from "../src/SkillCreatorExtension";
import { Command } from "commander";
import chalk from "chalk";
const binName = "skill-creator";
const program = new Command();

function getCommandName() {
  const binObj = bin as Record<string, string>;
  const binPath = binObj["skill-creator"] || "";
  return binPath.split("/").pop()?.slice(0, -3) || binName;
}

program
  .name(getCommandName())
  .description("CLI tool for creating and managing Gemini CLI skills")
  .version(version);

program
  .command("create <name>")
  .description("Create a new skill")
  .option("-t, --template <template>", "Template to use", "basic")
  .option("-d, --description <description>", "Skill description")
  .option("-a, --author <author>", "Skill author")
  .option("-l, --language <language>", "Primary language")
  .action(async (name, options) => {
    try {
      const extension = new SkillCreatorExtension();

      // Build parameter array for the command
      const args = [name, options.template || "basic"];

      if (options.description) {
        args.push(`description=${options.description}`);
      }
      if (options.author) {
        args.push(`author=${options.author}`);
      }
      if (options.language) {
        args.push(`language=${options.language}`);
      }

      const result = await extension.executeCommand("create-skill", args);
      console.log(chalk.green(result));

      await extension.shutdown();
    } catch (error: unknown) {
      console.error(chalk.red(`Error: ${(error as Error).message}`));
      process.exit(1);
    }
  });

program
  .command("list-templates")
  .description("List available skill templates")
  .action(async () => {
    try {
      const extension = new SkillCreatorExtension();
      const result = await extension.executeCommand("list-templates");
      console.log(result);
      await extension.shutdown();
    } catch (error: unknown) {
      console.error(chalk.red(`Error: ${(error as Error).message}`));
      process.exit(1);
    }
  });

program
  .command("validate <name>")
  .description("Validate a skill configuration")
  .action(async name => {
    try {
      const extension = new SkillCreatorExtension();
      const result = await extension.executeCommand("validate-skill", [name]);
      console.log(chalk.green(result));
      await extension.shutdown();
    } catch (error: unknown) {
      console.error(chalk.red(`Error: ${(error as Error).message}`));
      process.exit(1);
    }
  });

// For integration with Gemini CLI slash commands
program
  .command("execute <command> [args...]")
  .description("Execute a slash command (for Gemini CLI integration)")
  .action(async (command, args) => {
    try {
      const extension = new SkillCreatorExtension();
      const result = await extension.executeCommand(command, args);
      console.log(result);
      await extension.shutdown();
    } catch (error: unknown) {
      console.error(chalk.red(`Error: ${(error as Error).message}`));
      process.exit(1);
    }
  });

program
  .command("help")
  .description("Show help information")
  .action(() => {
    program.outputHelp();
  });

program
  .command("about")
  .description("Show about information")
  .action(() => {
    console.log(`Skill Creator CLI
${name}
Version:${"\u00A0\u00A0\u00A0\u00A0\u00A0"}  ${version}
Author:${"\u00A0\u00A0\u00A0\u00A0\u00A0"}   ${author.name} - ${author.url}
Description:${"\u00A0"}  CLI tool for creating and managing Gemini CLI skills

Sponsor:${"\u00A0\u00A0\u00A0\u00A0"}   ${sponsor.url}

Repository:${"\u00A0\u00A0"} ${repository.url}
`);
  });
program.parse();
