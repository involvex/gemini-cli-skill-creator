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
  .option("-f, --force", "Overwrite existing skill")
  .option("--category <category>", "Skill category")
  .option("--tags <tags>", "Comma-separated tags")
  .option("--api <api>", "API integration to include")
  .action(async (name, options) => {
    try {
      const extension = new SkillCreatorExtension();

      // Build parameter array for the command
      const args = [name, options.template || "basic"];
      const commandOptions: Record<string, unknown> = {
        template: options.template,
        description: options.description,
        author: options.author,
        language: options.language,
        force: options.force,
        category: options.category,
        tags: options.tags
          ? options.tags.split(",").map((t: string) => t.trim())
          : undefined,
        api: options.api,
      };

      const result = await extension.executeCommand(
        "create-skill",
        args,
        commandOptions,
      );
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
  .option("-c, --category <category>", "Filter by category")
  .option("-D, --detailed", "Show detailed template information")
  .option("--search <query>", "Search templates")
  .option("--author <author>", "Filter by author")
  .action(async (options: Record<string, unknown>) => {
    try {
      const extension = new SkillCreatorExtension();
      const args: string[] = [];
      const commandOptions: Record<string, unknown> = {
        category: options.category,
        detailed: options.detailed,
        search: options.search,
        author: options.author,
      };
      const result = await extension.executeCommand(
        "list-templates",
        args,
        commandOptions,
      );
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
  .option("-f, --fix", "Attempt to fix validation issues automatically")
  .option("-D, --detailed", "Show detailed validation report")
  .option("--strict", "Enable strict validation mode")
  .action(async (name: string, options: Record<string, unknown>) => {
    try {
      const extension = new SkillCreatorExtension();
      const args: string[] = [name];
      const commandOptions: Record<string, unknown> = {
        fix: options.fix,
        detailed: options.detailed,
        strict: options.strict,
      };
      const result = await extension.executeCommand(
        "validate-skill",
        args,
        commandOptions,
      );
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
  .option("-o, --option <key=value>", "Pass options to command")
  .action(
    async (
      command: string,
      args: string[],
      options: Record<string, unknown>,
    ) => {
      try {
        const extension = new SkillCreatorExtension();

        // Parse options
        const commandOptions: Record<string, unknown> = {};
        if (options.option && Array.isArray(options.option)) {
          for (const opt of options.option) {
            const [key, value] = opt.split("=");
            if (key && value) {
              commandOptions[key] = value;
            }
          }
        }

        const result = await extension.executeCommand(
          command,
          args,
          commandOptions,
        );
        console.log(result);
        await extension.shutdown();
      } catch (error: unknown) {
        console.error(chalk.red(`Error: ${(error as Error).message}`));
        process.exit(1);
      }
    },
  );

// Enhanced commands
program
  .command("debug <name>")
  .description("Debug and analyze skill execution")
  .option("-t, --trace", "Enable detailed tracing")
  .option("-v, --verbose", "Verbose output")
  .option("--profile", "Enable performance profiling")
  .action(async (name: string, options: Record<string, unknown>) => {
    try {
      const extension = new SkillCreatorExtension();
      const args: string[] = [name];
      const commandOptions: Record<string, unknown> = {
        trace: options.trace,
        verbose: options.verbose,
        profile: options.profile,
      };
      const result = await extension.executeCommand(
        "debug-skill",
        args,
        commandOptions,
      );
      console.log(result);
      await extension.shutdown();
    } catch (error: unknown) {
      console.error(chalk.red(`Error: ${(error as Error).message}`));
      process.exit(1);
    }
  });

program
  .command("template-info <template>")
  .description("Show detailed information about a template")
  .option("-p, --parameters", "Show template parameters")
  .option("--dependencies", "Show template dependencies")
  .option("--api", "Show API integrations")
  .action(async (template: string, options: Record<string, unknown>) => {
    try {
      const extension = new SkillCreatorExtension();
      const args: string[] = [template];
      const commandOptions: Record<string, unknown> = {
        parameters: options.parameters,
        dependencies: options.dependencies,
        api: options.api,
      };
      const result = await extension.executeCommand(
        "template-info",
        args,
        commandOptions,
      );
      console.log(result);
      await extension.shutdown();
    } catch (error: unknown) {
      console.error(chalk.red(`Error: ${(error as Error).message}`));
      process.exit(1);
    }
  });

program
  .command("suggest [partial]")
  .description("Get command suggestions based on partial input")
  .action(async (partial?: string) => {
    try {
      const extension = new SkillCreatorExtension();
      const args: string[] = partial ? [partial] : [];
      const result = await extension.executeCommand("suggest", args);
      console.log(result);
      await extension.shutdown();
    } catch (error: unknown) {
      console.error(chalk.red(`Error: ${(error as Error).message}`));
      process.exit(1);
    }
  });

program
  .command("history [limit]")
  .description("Show command execution history")
  .option("-f, --failed-only", "Show only failed commands")
  .option("-c, --clear", "Clear command history")
  .action(async (limit?: string, options?: Record<string, unknown>) => {
    try {
      const extension = new SkillCreatorExtension();
      const args: string[] = limit ? [limit] : [];
      const commandOptions: Record<string, unknown> = {
        "failed-only": options?.failedOnly,
        clear: options?.clear,
      };
      const result = await extension.executeCommand(
        "history",
        args,
        commandOptions,
      );
      console.log(result);
      await extension.shutdown();
    } catch (error: unknown) {
      console.error(chalk.red(`Error: ${(error as Error).message}`));
      process.exit(1);
    }
  });

// Version control integration
program
  .command("init <name>")
  .description("Initialize a skill with version control")
  .option("-t, --template <template>", "Template to use", "basic")
  .option("--git", "Initialize git repository")
  .option("--remote <url>", "Add remote repository")
  .action(async (name: string, options: Record<string, unknown>) => {
    try {
      const extension = new SkillCreatorExtension();
      const args: string[] = [name, (options?.template as string) || "basic"];
      const commandOptions: Record<string, unknown> = {
        template: options.template,
        git: options.git,
        remote: options.remote,
      };
      const result = await extension.executeCommand(
        "init-skill",
        args,
        commandOptions,
      );
      console.log(chalk.green(result));
      await extension.shutdown();
    } catch (error: unknown) {
      console.error(chalk.red(`Error: ${(error as Error).message}`));
      process.exit(1);
    }
  });

program
  .command("metrics")
  .description("Show template and usage metrics")
  .option("--templates", "Show template metrics")
  .option("--performance", "Show performance metrics")
  .action(async (options: Record<string, unknown>) => {
    try {
      const extension = new SkillCreatorExtension();
      const args: string[] = [];
      const commandOptions: Record<string, unknown> = {
        templates: options.templates,
        performance: options.performance,
      };
      const result = await extension.executeCommand(
        "metrics",
        args,
        commandOptions,
      );
      console.log(result);
      await extension.shutdown();
    } catch (error: unknown) {
      console.error(chalk.red(`Error: ${(error as Error).message}`));
      process.exit(1);
    }
  });

program
  .command("help [command]")
  .description("Show help information")
  .action(async command => {
    if (command) {
      // Show specific command help
      const extension = new SkillCreatorExtension();
      try {
        const result = await extension.executeCommand("help", [command]);
        console.log(result);
      } catch {
        console.log(chalk.red(`Command '${command}' not found`));
      }
      await extension.shutdown();
    } else {
      program.outputHelp();
    }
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

program
  .command("create-plugin <name>")
  .description("Create a new plugin from a template")
  .option("-d, --dir <directory>", "Directory to create the plugin in")
  .option("-t, --template <template>", "Template to use", "basic")
  .option("-f, --force", "Overwrite existing files")
  .option("-v, --verbose", "Enable detailed logging")
  .option("-h, --help", "Show usage guide")
  .option("-a, --author <author>", "Plugin author")
  .option("--desc <description>", "Plugin description")
  .option("-l, --license <license>", "Plugin license", "MIT")
  .option("-r, --repository <repository>", "Git repository URL")
  .action(async (name: string, options: Record<string, unknown>) => {
    try {
      const extension = new SkillCreatorExtension();
      const args: string[] = [name];
      const commandOptions: Record<string, unknown> = {
        directory: options.dir,
        template: options.template,
        force: options.force,
        verbose: options.verbose,
        help: options.help,
        author: options.author,
        description: options.desc,
        license: options.license,
        repository: options.repository,
      };
      const result = await extension.executeCommand(
        "create-plugin",
        args,
        commandOptions,
      );
      console.log(chalk.green(result));
      await extension.shutdown();
    } catch (error: unknown) {
      console.error(chalk.red(`Error: ${(error as Error).message}`));
      process.exit(1);
    }
  });
program.parse();
