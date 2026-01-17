import {
  CommandHandler,
  CommandInfo,
  CommandCategory,
} from "./CommandRegistry";
import { ErrorHandler } from "../utils/ErrorHandler";
import { Logger } from "../utils/Logger";
import * as fs from "fs-extra";
import * as path from "path";
import chalk from "chalk";
import * as os from "os";

export interface PluginConfig {
  name: string;
  version: string;
  description: string;
  author: string;
  main: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  scripts?: Record<string, string>;
  keywords?: string[];
  license?: string;
  repository?: {
    type: string;
    url: string;
  };
  bugs?: {
    url: string;
  };
  homepage?: string;
}

export interface PluginTemplate {
  name: string;
  description: string;
  category: string;
  path: string;
  parameters: TemplateParameter[];
  files: TemplateFile[];
  hooks?: TemplateHook[];
}

export interface TemplateParameter {
  name: string;
  type: "string" | "choice" | "boolean" | "number";
  description: string;
  required: boolean;
  default?: string | boolean | number;
  choices?: string[];
  validation?: RegExp;
}

export interface TemplateFile {
  source: string;
  destination: string;
  template: boolean;
  condition?: string;
}

export interface TemplateHook {
  name: string;
  script: string;
  condition?: string;
  order: number;
}

export interface CreatePluginOptions {
  directory?: string;
  template?: string;
  force?: boolean;
  verbose?: boolean;
  interactive?: boolean;
  author?: string;
  description?: string;
  license?: string;
  repository?: string;
  help?: boolean;
  hooks?: string[];
  parameters?: Record<string, unknown>;
}

type PromptQuestion = import("inquirer").DistinctQuestion<
  import("inquirer").Answers
>;

export class CreatePluginCommand {
  private logger: Logger;
  private errorHandler: ErrorHandler;
  private templatesDir: string;
  private configPath: string;
  private templateCache: Map<string, PluginTemplate> = new Map();
  private readonly defaultTemplate = "basic";
  private readonly templateHelpers: Record<string, (value: unknown) => string> =
    {
      pascalCase: value => this.toPascalCase(String(value ?? "")),
      camelCase: value => this.toCamelCase(String(value ?? "")),
      kebabCase: value => this.toKebabCase(String(value ?? "")),
      snakeCase: value => this.toSnakeCase(String(value ?? "")),
      upperCase: value => String(value ?? "").toUpperCase(),
      lowerCase: value => String(value ?? "").toLowerCase(),
      titleCase: value => this.toTitleCase(String(value ?? "")),
    };

  constructor(
    logger: Logger,
    errorHandler: ErrorHandler,
    templatesDir: string = path.join(
      __dirname,
      "..",
      "..",
      "templates",
      "plugins",
    ),
  ) {
    this.logger = logger;
    this.errorHandler = errorHandler;
    this.templatesDir = templatesDir;
    this.configPath = path.join(os.homedir(), ".skills-creatorrc");
    // this.promptInteractiveMode = false;
  }

  public getCommandInfo(): CommandInfo {
    return {
      name: "create-plugin",
      description: "Create a new plugin from a template",
      usage: "create-plugin <name> -d <directory> -t <template>",
      aliases: ["cp", "plugin", "create-plug"],
      category: CommandCategory.CREATION,
      examples: [
        "create-plugin data-fetcher -d ./plugins -t api-integration -f",
        "create-plugin my-plugin --template basic --verbose",
        "cp ui-component -d ./src/plugins -t ui-component",
      ],
      options: [
        {
          name: "directory",
          description: "Directory to create the plugin in",
          type: "string",
          required: true,
          shortcut: "d",
        },
        {
          name: "template",
          description: "Template to use for plugin creation",
          type: "string",
          default: "basic",
          shortcut: "t",
        },
        {
          name: "force",
          description: "Overwrite existing files",
          type: "boolean",
          shortcut: "f",
        },
        {
          name: "verbose",
          description: "Enable detailed logging",
          type: "boolean",
          shortcut: "v",
        },
        {
          name: "help",
          description: "Show usage guide",
          type: "boolean",
          shortcut: "h",
        },
        {
          name: "author",
          description: "Plugin author",
          type: "string",
          shortcut: "a",
        },
        {
          name: "description",
          description: "Plugin description",
          type: "string",
          shortcut: "desc",
        },
        {
          name: "license",
          description: "Plugin license",
          type: "string",
          default: "MIT",
          shortcut: "l",
        },
        {
          name: "repository",
          description: "Git repository URL",
          type: "string",
          shortcut: "r",
        },
      ],
    };
  }

  public getHandler(): CommandHandler {
    return async (args: string[], options?: Record<string, unknown>) => {
      const opts = this.parseOptions(options || {});

      if (opts.help) {
        return this.showHelp();
      }

      return await this.execute(args[0], opts);
    };
  }

  private parseOptions(options: Record<string, unknown>): CreatePluginOptions {
    return {
      directory: options.directory as string,
      template: (options.template as string) || "basic",
      force: options.force as boolean,
      verbose: options.verbose as boolean,
      interactive: options.interactive as boolean,
      author: options.author as string,
      description: options.description as string,
      license: (options.license as string) || "MIT",
      repository: options.repository as string,
      hooks: (options.hooks as string[]) || [],
      parameters: (options.parameters as Record<string, unknown>) || undefined,
    };
  }

  private async showHelp(): Promise<string> {
    const info = this.getCommandInfo();
    let help = `${chalk.bold.blue(info.name)} - ${info.description}\n\n`;
    help += `${chalk.underline("Usage:")} ${info.usage}\n\n`;

    help += `${chalk.underline("Options:")}\n`;
    info.options?.forEach(opt => {
      const shortcut = opt.shortcut ? `-${opt.shortcut}, ` : "";
      help += `  ${shortcut}--${opt.name}: ${opt.description}`;
      if (opt.default !== undefined) {
        help += ` [default: ${opt.default}]`;
      }
      help += "\n";
    });

    help += `\n${chalk.underline("Examples:")}\n`;
    info.examples?.forEach(ex => {
      help += `  ${ex}\n`;
    });

    help += `\n${chalk.underline("Available Templates:")}\n`;
    const templates = await this.listTemplates();
    templates.forEach((template: PluginTemplate) => {
      help += `  ${template.name}: ${template.description}\n`;
    });

    return help;
  }

  private async execute(
    name: string,
    options: CreatePluginOptions,
  ): Promise<string> {
    try {
      await this.ensureDefaultTemplates();

      // Validate plugin name
      this.validatePluginName(name);

      // Load configuration
      const config = await this.loadConfig();

      // Interactive mode if arguments are missing
      const finalOptions = await this.resolveOptions(name, options, config);

      // Get template
      const template = await this.getTemplate(finalOptions.template!);

      // Resolve template parameters (prompt if necessary)
      const templateParameters = await this.collectTemplateParameters(
        template,
        name,
        finalOptions,
      );

      // Validate directory
      const targetDir = await this.validateDirectory(
        finalOptions.directory!,
        name,
        finalOptions.force,
      );

      // Create plugin
      await this.createPlugin(
        name,
        template,
        targetDir,
        finalOptions,
        templateParameters,
      );

      // Run post-generation hooks
      if (template.hooks?.length) {
        await this.runHooks(
          template.hooks,
          targetDir,
          templateParameters,
          finalOptions.verbose,
        );
      }

      // Generate summary
      return this.generateSummary(name, targetDir, template, finalOptions);
    } catch (error) {
      this.errorHandler.handleError(error, "Failed to create plugin");
      throw error;
    }
  }

  private validatePluginName(name: string): void {
    if (!name) {
      throw new Error("Plugin name is required");
    }

    // Check for valid characters (alphanumeric + hyphens, no spaces)
    const validNameRegex = /^[a-zA-Z0-9-]+$/;
    if (!validNameRegex.test(name)) {
      throw new Error(
        "Plugin name must contain only alphanumeric characters and hyphens (no spaces)",
      );
    }

    // Check for reserved names
    const reservedNames = ["node", "npm", "git", "package", "index", "main"];
    if (reservedNames.includes(name.toLowerCase())) {
      throw new Error(
        `'${name}' is a reserved name and cannot be used for plugins`,
      );
    }

    // Check length
    if (name.length < 2 || name.length > 50) {
      throw new Error("Plugin name must be between 2 and 50 characters");
    }
  }

  private async loadConfig(): Promise<Record<string, unknown>> {
    try {
      if (await fs.pathExists(this.configPath)) {
        const content = await fs.readFile(this.configPath, "utf-8");
        return JSON.parse(content);
      }
    } catch {
      this.logger.warn("Failed to load config file, using defaults");
    }
    return {};
  }

  private async resolveOptions(
    name: string,
    options: CreatePluginOptions,
    config: Record<string, unknown>,
  ): Promise<CreatePluginOptions> {
    const finalOptions = { ...options };

    // Use config defaults if not provided
    if (!finalOptions.author && config.author) {
      finalOptions.author = config.author as string;
    }
    if (!finalOptions.directory && config.defaultDirectory) {
      finalOptions.directory = config.defaultDirectory as string;
    }
    if (!finalOptions.template && config.defaultTemplate) {
      finalOptions.template = config.defaultTemplate as string;
    }

    // Interactive mode for missing required options
    const requiresPrompt =
      finalOptions.interactive === true ||
      !finalOptions.directory ||
      !finalOptions.template ||
      !finalOptions.author;

    if (requiresPrompt) {
      const interactive = await this.promptInteractiveMode(name, finalOptions);
      Object.assign(finalOptions, interactive);
    }

    if (!finalOptions.directory) {
      throw new Error("Target directory is required");
    }
    if (!finalOptions.template) {
      finalOptions.template = this.defaultTemplate;
    }
    if (!finalOptions.author) {
      finalOptions.author = "Anonymous";
    }

    return finalOptions;
  }

  public async promptInteractiveMode(
    name: string,
    finalOptions: CreatePluginOptions,
  ): Promise<CreatePluginOptions> {
    const inquirerModule = await import("inquirer");
    const inquirer = inquirerModule.default;
    const templates = await this.listTemplates();

    if (templates.length === 0) {
      throw new Error(
        "No plugin templates available. Please add a template to continue.",
      );
    }

    const questions: PromptQuestion[] = [];

    if (!finalOptions.directory) {
      questions.push({
        type: "input",
        name: "directory",
        message: "Where should the plugin be created?",
        default: path.join(process.cwd(), "plugins"),
        validate: (input: unknown) => {
          const value = typeof input === "string" ? input : String(input ?? "");
          return value.trim().length > 0 || "Directory is required";
        },
      } as PromptQuestion);
    }

    if (!finalOptions.template) {
      questions.push({
        type: "select",
        name: "template",
        message: "Select a template",
        default: this.defaultTemplate,
        choices: templates.map(template => ({
          name: `${template.name} – ${template.description}`,
          value: template.name,
        })),
      } as PromptQuestion);
    }

    if (!finalOptions.description) {
      questions.push({
        type: "input",
        name: "description",
        message: "Provide a short description",
        default: `A ${name} plugin`,
        validate: (input: unknown) => {
          const value = typeof input === "string" ? input : String(input ?? "");
          return (
            value.trim().length >= 5 ||
            "Description must be at least 5 characters"
          );
        },
      } as PromptQuestion);
    }

    if (!finalOptions.author) {
      questions.push({
        type: "input",
        name: "author",
        message: "Author name",
        default: os.userInfo().username,
        validate: (input: unknown) => {
          const value = typeof input === "string" ? input : String(input ?? "");
          return value.trim().length > 0 || "Author is required";
        },
      } as PromptQuestion);
    }

    if (!finalOptions.license) {
      questions.push({
        type: "input",
        name: "license",
        message: "License",
        default: "MIT",
      } as PromptQuestion);
    }

    if (!finalOptions.repository) {
      questions.push({
        type: "input",
        name: "repository",
        message: "Repository URL (optional)",
        validate: (input: unknown) => {
          if (input === undefined || input === null) return true;
          const value = typeof input === "string" ? input : String(input);
          return value.length === 0 || /^https?:\/\//.test(value)
            ? true
            : "Provide a valid URL";
        },
      } as PromptQuestion);
    }

    if (!finalOptions.force) {
      questions.push({
        type: "confirm",
        name: "force",
        message: "Overwrite existing directory if it exists?",
        default: false,
      } as PromptQuestion);
    }

    if (questions.length === 0) {
      return finalOptions;
    }

    const answers = await inquirer.prompt(questions as PromptQuestion[]);
    return {
      ...finalOptions,
      ...answers,
    };
  }

  private async collectTemplateParameters(
    template: PluginTemplate,
    pluginName: string,
    options: CreatePluginOptions,
  ): Promise<Record<string, unknown>> {
    const parameters = await this.processParameters(
      template.parameters,
      pluginName,
      options,
    );

    if (!template.parameters?.length) {
      return parameters;
    }

    const missingParams = template.parameters.filter(param => {
      const value =
        parameters[param.name] ?? options.parameters?.[param.name] ?? null;
      return value === null || value === undefined;
    });

    if (missingParams.length === 0) {
      return parameters;
    }

    const shouldPrompt = options.interactive !== false;

    if (shouldPrompt) {
      const inquirerModule = await import("inquirer");
      const inquirer = inquirerModule.default;
      const questions: PromptQuestion[] = missingParams.map(
        param =>
          ({
            type: this.mapParameterTypeToPrompt(param.type, param.choices),
            name: param.name,
            message: param.description,
            choices: param.choices?.map(choice => ({
              name: choice,
              value: choice,
            })),
            default: param.default,
            validate: (input: unknown) =>
              this.validateParameterInput(param, input),
          }) as PromptQuestion,
      );

      const answers = await inquirer.prompt(questions as PromptQuestion[]);
      Object.assign(parameters, answers);
    } else {
      const missingNames = missingParams.map(param => param.name).join(", ");
      throw new Error(
        `Missing required template parameters: ${missingNames}. ` +
          "Enable interactive mode or provide parameters programmatically.",
      );
    }

    return {
      ...parameters,
      ...(options.parameters || {}),
    };
  }

  private mapParameterTypeToPrompt(
    type: TemplateParameter["type"],
    choices?: string[],
  ): "input" | "select" | "confirm" | "number" {
    if (type === "choice" && choices?.length) {
      return "select";
    }
    if (type === "boolean") {
      return "confirm";
    }
    if (type === "number") {
      return "number";
    }
    return "input";
  }

  private validateParameterInput(
    param: TemplateParameter,
    rawValue: unknown,
  ): boolean | string {
    const value = rawValue ?? param.default;

    if (
      param.required &&
      (value === undefined || value === null || value === "")
    ) {
      return `${param.name} is required`;
    }

    if (param.type === "number" && value !== undefined && value !== null) {
      const num = Number(value);
      if (Number.isNaN(num)) {
        return `${param.name} must be a number`;
      }
    }

    if (param.type === "choice" && param.choices && value) {
      if (!param.choices.includes(String(value))) {
        return `${param.name} must be one of: ${param.choices.join(", ")}`;
      }
    }

    if (param.validation && value) {
      const regex = new RegExp(param.validation);
      if (!regex.test(String(value))) {
        return `${param.name} is invalid`;
      }
    }

    return true;
  }

  private async processParameters(
    templateParams: TemplateParameter[],
    pluginName: string,
    options: CreatePluginOptions,
  ): Promise<Record<string, unknown>> {
    const parameters: Record<string, unknown> = {
      name: pluginName,
      version: "1.0.0",
      description: options.description || `A ${pluginName} plugin`,
      author: options.author || "Anonymous",
      license: options.license || "MIT",
      repository: options.repository,
      createdAt: new Date().toISOString(),
      year: new Date().getFullYear(),
      packageName: this.toPackageName(pluginName),
      pascalName: this.toPascalCase(pluginName),
      camelName: this.toCamelCase(pluginName),
      kebabName: this.toKebabCase(pluginName),
      snakeName: this.toSnakeCase(pluginName),
      titleName: this.toTitleCase(pluginName),
      ...(options.parameters || {}),
    };

    for (const param of templateParams) {
      if (param.name !== "name" && parameters[param.name] === undefined) {
        // Use default value if available
        if (param.default !== undefined) {
          parameters[param.name] = param.default;
        } else if (param.required) {
          throw new Error(`Required parameter '${param.name}' is missing`);
        }
      }

      // Validate parameter
      if (param.validation && parameters[param.name]) {
        const value = String(parameters[param.name]);
        if (!param.validation.test(value)) {
          throw new Error(`Parameter '${param.name}' failed validation`);
        }
      }
    }

    return parameters;
  }

  private async processTemplateFile(
    file: TemplateFile,
    templatePath: string,
    targetDir: string,
    parameters: Record<string, unknown>,
  ): Promise<void> {
    const sourcePath = path.join(templatePath, file.source);
    const destPath = path.join(targetDir, file.destination);

    // Check condition
    if (file.condition && !this.evaluateCondition(file.condition, parameters)) {
      return;
    }

    // Ensure destination directory exists
    await fs.ensureDir(path.dirname(destPath));

    if (file.template) {
      const content = await fs.readFile(sourcePath, "utf-8");
      const processedContent = this.processTemplateContent(content, parameters);
      await fs.writeFile(destPath, processedContent);
    } else {
      await fs.copy(sourcePath, destPath);
    }

    this.logger.debug(`Processed file: ${file.destination}`);
  }

  private processTemplateContent(
    content: string,
    parameters: Record<string, unknown>,
  ): string {
    let processed = content;

    processed = processed.replace(
      /{{\s*([a-zA-Z]+)\s+([a-zA-Z0-9_.-]+)\s*}}/g,
      (_match, helperName: string, key: string) => {
        const helper = this.templateHelpers[helperName];
        if (!helper) {
          return String(parameters[key] ?? "");
        }
        return helper(parameters[key]);
      },
    );

    for (const [key, value] of Object.entries(parameters)) {
      const regex = new RegExp(`{{*${key}*}}`, "g");
      processed = processed.replace(regex, String(value ?? ""));
    }

    return processed;
  }

  private evaluateCondition(
    condition: string,
    parameters: Record<string, unknown>,
  ): boolean {
    // Simple condition evaluation (can be enhanced)
    try {
      // Replace parameter placeholders in condition
      let evalCondition = condition;
      for (const [key, value] of Object.entries(parameters)) {
        const regex = new RegExp(`\\b${key}\\b`, "g");
        evalCondition = evalCondition.replace(regex, JSON.stringify(value));
      }

      return eval(evalCondition);
    } catch {
      return false;
    }
  }

  private async generatePackageJson(
    name: string,
    targetDir: string,
    parameters: Record<string, unknown>,
    options: CreatePluginOptions,
  ): Promise<void> {
    const packageJson: PluginConfig = {
      name,
      version: "1.0.0",
      description: (parameters.description as string) || `A ${name} plugin`,
      //   author: (parameters.author as string) || "Anonymous",
      main: "dist/index.js",
      license: (parameters.license as string) || "MIT",

      author: options.author || "Anonymous",
      keywords: [
        "plugin",
        "gemini-cli",
        name,
        this.getTemplateKeyword(parameters),
      ],
      scripts: {
        build: "tsc",
        dev: "tsc --watch",
        test: "jest",
        lint: "eslint src --ext .ts",
        "lint:fix": "eslint src --ext .ts --fix",
        prepare: "npm run build",
      },
      devDependencies: {
        "@types/node": "^20.0.0",
        "@typescript-eslint/eslint-plugin": "^6.0.0",
        "@typescript-eslint/parser": "^6.0.0",
        eslint: "^8.0.0",
        jest: "^29.0.0",
        typescript: "^5.0.0",
      },
    };

    if (parameters.repository) {
      packageJson.repository = {
        type: "git",
        url: parameters.repository as string,
      };
      packageJson.bugs = {
        url: `${parameters.repository as string}/issues`,
      };
      packageJson.homepage = `${parameters.repository as string}#readme`;
    }

    const packagePath = path.join(targetDir, "package.json");
    await fs.writeJson(packagePath, packageJson, { spaces: 2 });
  }

  private async generateReadme(
    name: string,
    targetDir: string,
    template: PluginTemplate,
    parameters: Record<string, unknown>,
  ): Promise<void> {
    const readme = `# ${name}

${parameters.description}

${template.description}

## Installation

\`\`\`bash
npm install ${name}
\`\`\`

## Usage

\`\`\`typescript
import { ${this.toPascalCase(name)} } from '${name}';

const plugin = new ${this.toPascalCase(name)}();
await plugin.initialize();
const result = await plugin.execute();
\`\`\`

## Features

- Strong typing out of the box
- Example implementation demonstrating lifecycle methods
- Ready-to-run test setup with Jest and ts-jest
- ${template.category} focused scaffolding

## Development

\`\`\`bash
# Install dependencies
npm install

# Build
npm run build

# Run tests
npm test

# Lint
npm run lint
\`\`\`

## Configuration

| Field | Description | Default |
| ----- | ----------- | ------- |
| author | Listed package author | ${parameters.author} |
| license | Package license | ${parameters.license} |
| repository | Git URL for the project | ${parameters.repository ?? "N/A"} |

## License

${parameters.license} ${parameters.year} ${parameters.author}
`;

    const readmePath = path.join(targetDir, "README.md");
    await fs.writeFile(readmePath, readme);
  }

  private async generateUsage(
    name: string,
    targetDir: string,
    template: PluginTemplate,
    parameters: Record<string, unknown>,
  ): Promise<void> {
    const usage = `# ${name} Plugin Usage Guide

## Overview

This plugin was created using the \`${template.name}\` template.

## Quick Start

1. **Install dependencies:**
   \`\`\`bash
   cd ${path.basename(targetDir)}
   npm install
   \`\`\`

2. **Build the plugin:**
   \`\`\`bash
   npm run build
   \`\`\`

3. **Run tests:**
   \`\`\`bash
   npm test
   \`\`\`

## Development

### Project Structure

\`\`\`
${name}/
├── src/           # Source code
├── tests/         # Test files
├── dist/          # Compiled output
├── config/        # Configuration files
├── examples/      # Usage examples
├── README.md      # Documentation
├── USAGE.md       # This file
└── package.json   # Package configuration
\`\`\`

### Available Scripts

- \`npm run build\` - Compile TypeScript to JavaScript
- \`npm run dev\` - Watch mode compilation
- \`npm run test\` - Run unit tests
- \`npm run lint\` - Lint source code
- \`npm run lint:fix\` - Fix linting issues

## Template-Specific Instructions

${template.description}

## Template Options

${this.describeTemplateParameters(template.parameters)}

## Next Steps

1. Implement your plugin logic in \`src/index.ts\`
2. Add tests in the \`tests/\` directory
3. Update this documentation as needed
4. Publish your plugin when ready

## Support

For issues and questions, please refer to the plugin's repository or contact the author: ${parameters.author}
`;

    const usagePath = path.join(targetDir, "USAGE.md");
    await fs.writeFile(usagePath, usage);
  }

  private async runHooks(
    hooks: TemplateHook[],
    targetDir: string,
    context: Record<string, unknown>,
    verbose?: boolean,
  ): Promise<void> {
    // Sort hooks by order
    const sortedHooks = hooks.sort((a, b) => a.order - b.order);

    for (const hook of sortedHooks) {
      try {
        if (
          hook.condition &&
          !this.evaluateCondition(hook.condition, context)
        ) {
          continue;
        }

        this.logger.info(`Running hook: ${hook.name}`);

        // Execute hook script (can be enhanced for different hook types)
        if (hook.script === "npm-install") {
          await this.runNpmInstall(targetDir, verbose);
        } else if (hook.script === "git-init") {
          await this.runGitInit(targetDir);
        } else if (hook.script.startsWith("npm:")) {
          const script = hook.script.substring(4);
          await this.runNpmScript(targetDir, script);
        }
      } catch {
        this.logger.warn(`Hook '${hook.name}' failed`);
      }
    }
  }

  private async runNpmInstall(
    targetDir: string,
    verbose: boolean = false,
  ): Promise<void> {
    const { spawn } = await import("child_process");
    const npmCommand = process.env.npm_execpath || "npm";
    return new Promise((resolve, reject) => {
      const npm = spawn(npmCommand, ["install"], {
        cwd: targetDir,
        stdio: verbose ? "inherit" : "pipe",
        shell: true,
        env: { ...process.env },
      });

      npm.on("close", code => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`npm install failed with code ${code}`));
        }
      });
    });
  }

  private async runGitInit(targetDir: string): Promise<void> {
    const { spawn } = await import("child_process");
    return new Promise((resolve, reject) => {
      const git = spawn("git", ["init"], {
        cwd: targetDir,
        stdio: "pipe",
      });

      git.on("close", code => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`git init failed with code ${code}`));
        }
      });
    });
  }

  private async runNpmScript(
    targetDir: string,
    script: string,
    verbose?: boolean,
  ): Promise<void> {
    const { spawn } = await import("child_process");
    const npmCommand = process.env.npm_execpath || "npm";
    return new Promise((resolve, reject) => {
      const npm = spawn(npmCommand, ["run", script], {
        cwd: targetDir,
        stdio: verbose ? "inherit" : "pipe",
        shell: true,
        env: { ...process.env },
      });

      npm.on("close", code => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`npm run ${script} failed with code ${code}`));
        }
      });
    });
  }

  private generateSummary(
    name: string,
    targetDir: string,
    template: PluginTemplate,
    options: CreatePluginOptions,
  ): string {
    console.log("Generating summary with options:", options);
    let summary = `${chalk.green("✅")} Plugin '${name}' created successfully!\n\n`;
    summary += `${chalk.bold("Location:")} ${targetDir}\n`;
    summary += `${chalk.bold("Template:")} ${template.name}\n`;
    summary += `${chalk.bold("Description:")} ${template.description}\n\n`;

    summary += `${chalk.bold("Next Steps:")}\n`;
    summary += `1. ${chalk.cyan(`cd ${targetDir}`)}\n`;
    summary += `2. ${chalk.cyan(`npm install ${options.force ? "--force" : ""}`)} - Install dependencies\n`;
    summary += `3. ${chalk.cyan("npm run build")} - Build the plugin\n`;
    summary += `4. ${chalk.cyan("npm test")} - Run tests\n`;
    summary += `5. Edit ${chalk.yellow("src/index.ts")} to implement your plugin logic\n\n`;

    summary += `${chalk.bold("Documentation:")}\n`;
    summary += `- ${chalk.cyan("README.md")} - Project overview\n`;
    summary += `- ${chalk.cyan("USAGE.md")} - Step-by-step guide\n\n`;

    summary += `${chalk.dim("Happy coding! 🚀")}`;

    return summary;
  }

  private async ensureDefaultTemplates(): Promise<void> {
    await fs.ensureDir(this.templatesDir);

    await Promise.all([
      this.ensureTemplateExists("basic", this.createBasicTemplate.bind(this)),
      this.ensureTemplateExists(
        "api-integration",
        this.createApiIntegrationTemplate.bind(this),
      ),
      this.ensureTemplateExists(
        "ui-component",
        this.createUiComponentTemplate.bind(this),
      ),
      this.ensureTemplateExists(
        "database-connector",
        this.createDatabaseConnectorTemplate.bind(this),
      ),
    ]);
  }

  private async ensureTemplateExists(
    templateName: string,
    factory: (templateDir: string) => Promise<void>,
  ): Promise<void> {
    const dir = path.join(this.templatesDir, templateName);
    const manifestPath = path.join(dir, "template.json");

    if (await fs.pathExists(manifestPath)) {
      return;
    }

    await factory(dir);
  }

  private async createBasicTemplate(templateDir: string): Promise<void> {
    // Create basic plugin template
    const basicTemplate = {
      description: "A basic plugin template with essential structure",
      category: "general",
      parameters: [
        {
          name: "name",
          type: "string" as const,
          description: "The name of the plugin",
          required: true,
        },
        {
          name: "description",
          type: "string" as const,
          description: "A brief description of what the plugin does",
          required: true,
        },
        {
          name: "author",
          type: "string" as const,
          description: "The author of the plugin",
          required: false,
          default: "Anonymous",
        },
      ],
      files: [
        {
          source: "src/index.ts",
          destination: "src/index.ts",
          template: true,
        },
        {
          source: "tests/index.test.ts",
          destination: "tests/index.test.ts",
          template: true,
        },
        {
          source: "tsconfig.json",
          destination: "tsconfig.json",
          template: true,
        },
        {
          source: "jest.config.js",
          destination: "jest.config.js",
          template: true,
        },
        {
          source: ".eslintrc.js",
          destination: ".eslintrc.js",
          template: true,
        },
        {
          source: ".gitignore",
          destination: ".gitignore",
          template: false,
        },
      ],
      hooks: [
        {
          name: "npm-install",
          script: "npm-install",
          order: 1,
        },
      ],
    };

    await fs.ensureDir(templateDir);
    await fs.writeJson(path.join(templateDir, "template.json"), basicTemplate, {
      spaces: 2,
    });

    await this.createBasicTemplateFiles(templateDir);
  }

  private async createBasicTemplateFiles(templateDir: string): Promise<void> {
    const srcDir = path.join(templateDir, "src");
    const testsDir = path.join(templateDir, "tests");

    await fs.ensureDir(srcDir);
    await fs.ensureDir(testsDir);

    // src/index.ts
    await fs.writeFile(
      path.join(srcDir, "index.ts"),
      `/**
 * {{name}} Plugin
 * {{description}}
 * 
 * @author {{author}}
 * @version 1.0.0
 */

export interface {{pascalCase name}}Options {
  // TODO: Define plugin options
}

export class {{pascalCase name}} {
  private options: {{pascalCase name}}Options;

  constructor(options: {{pascalCase name}}Options = {}) {
    this.options = options;
  }

  /**
   * Initialize the plugin
   */
  async initialize(): Promise<void> {
    console.log('{{name}} plugin initialized');
    // TODO: Add initialization logic
  }

  /**
   * Execute the plugin's main functionality
   */
  async execute(): Promise<any> {
    // TODO: Implement main plugin logic
    console.log('{{name}} plugin executed');
    return { success: true };
  }

  /**
   * Clean up resources
   */
  async cleanup(): Promise<void> {
    // TODO: Add cleanup logic
    console.log('{{name}} plugin cleaned up');
  }
}

export default {{pascalCase name}};
`,
    );

    // tests/index.test.ts
    await fs.writeFile(
      path.join(testsDir, "index.test.ts"),
      `import { {{pascalCase name}} } from '../src/index';

describe('{{name}}', () => {
  let plugin: {{pascalCase name}};

  beforeEach(() => {
    plugin = new {{pascalCase name}}();
  });

  test('should initialize successfully', async () => {
    await expect(plugin.initialize()).resolves.not.toThrow();
  });

  test('should execute successfully', async () => {
    await plugin.initialize();
    const result = await plugin.execute();
    expect(result.success).toBe(true);
  });

  test('should cleanup successfully', async () => {
    await expect(plugin.cleanup()).resolves.not.toThrow();
  });
});
`,
    );

    // tsconfig.json
    await fs.writeFile(
      path.join(templateDir, "tsconfig.json"),
      `{
  "compilerOptions": {
    "target": "ES2020",
    "module": "commonjs",
    "lib": ["ES2020"],
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist", "tests"]
}
`,
    );

    // jest.config.js
    await fs.writeFile(
      path.join(templateDir, "jest.config.js"),
      `module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/__tests__/**/*.ts', '**/?(*.)+(spec|test).ts'],
  transform: {
    '^.+\\.ts$': 'ts-jest',
  },
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/**/*.d.ts',
  ],
  coverageDirectory: 'coverage',
  coverageReporters: ['text', 'lcov', 'html'],
};
`,
    );

    // .eslintrc.js
    await fs.writeFile(
      path.join(templateDir, ".eslintrc.js"),
      `module.exports = {
  parser: '@typescript-eslint/parser',
  parserOptions: {
    ecmaVersion: 2020,
    sourceType: 'module',
  },
  extends: [
    '@typescript-eslint/recommended',
  ],
  rules: {
    '@typescript-eslint/no-explicit-any': 'warn',
    '@typescript-eslint/no-unused-vars': 'error',
    '@typescript-eslint/explicit-function-return-type': 'off',
  },
};
`,
    );

    // .gitignore
    await fs.writeFile(
      path.join(templateDir, ".gitignore"),
      `# Dependencies
node_modules/

# Build output
dist/
build/

# Coverage
coverage/

# Logs
*.log
npm-debug.log*

# IDE
.vscode/
.idea/

# OS
.DS_Store
Thumbs.db

# Environment
.env
.env.local
.env.*.local
`,
    );
  }

  private async createApiIntegrationTemplate(
    templateDir: string,
  ): Promise<void> {
    await fs.ensureDir(templateDir);
    const template = {
      description:
        "A plugin template for API integrations with HTTP client setup",
      category: "api",
      parameters: [
        {
          name: "name",
          type: "string" as const,
          description: "The name of the plugin",
          required: true,
        },
        {
          name: "baseUrl",
          type: "string" as const,
          description: "Base URL for the API",
          required: true,
        },
        {
          name: "authType",
          type: "choice" as const,
          description: "Authentication type",
          required: false,
          default: "none",
          choices: ["none", "bearer", "apikey", "oauth2"],
        },
      ],
      files: [
        {
          source: "src/client.ts",
          destination: "src/client.ts",
          template: true,
        },
        {
          source: "src/index.ts",
          destination: "src/index.ts",
          template: true,
        },
        {
          source: "tests/client.test.ts",
          destination: "tests/client.test.ts",
          template: true,
        },
      ],
      hooks: [],
    };

    await fs.writeJson(path.join(templateDir, "template.json"), template, {
      spaces: 2,
    });

    await this.writeFileIfMissing(
      path.join(templateDir, "src", "client.ts"),
      `import fetch from 'node-fetch';

export interface ApiClientOptions {
  baseUrl: string;
  authType?: 'none' | 'bearer' | 'apikey' | 'oauth2';
}

export class ApiClient {
  constructor(private readonly options: ApiClientOptions) {}

  async get(path: string, headers: Record<string, string> = {}) {
    const response = await fetch(this.options.baseUrl + '/' + path, {
      headers,
    });
    return response.json();
  }
}
`,
    );

    await this.writeFileIfMissing(
      path.join(templateDir, "src", "index.ts"),
      `import { ApiClient } from './client';

export class {{pascalCase name}}Service {
  private client: ApiClient;

  constructor() {
    this.client = new ApiClient({ baseUrl: '{{baseUrl}}', authType: '{{authType}}' });
  }

  async execute() {
    return this.client.get('/health');
  }
}
`,
    );

    await this.writeFileIfMissing(
      path.join(templateDir, "tests", "client.test.ts"),
      `describe('{{name}} client', () => {
  it('should be defined', () => {
    expect(true).toBe(true);
  });
});
`,
    );
  }

  private async createUiComponentTemplate(templateDir: string): Promise<void> {
    await fs.ensureDir(templateDir);
    const template = {
      description: "A plugin template for UI components with React integration",
      category: "ui",
      parameters: [
        {
          name: "name",
          type: "string" as const,
          description: "The name of the plugin",
          required: true,
        },
        {
          name: "componentType",
          type: "choice" as const,
          description: "Type of UI component",
          required: false,
          default: "functional",
          choices: ["functional", "class", "hook"],
        },
      ],
      files: [
        {
          source: "src/component.tsx",
          destination: "src/component.tsx",
          template: true,
        },
        {
          source: "src/index.ts",
          destination: "src/index.ts",
          template: true,
        },
        {
          source: "tests/component.test.tsx",
          destination: "tests/component.test.tsx",
          template: true,
        },
      ],
      hooks: [],
    };

    await fs.writeJson(path.join(templateDir, "template.json"), template, {
      spaces: 2,
    });

    await this.writeFileIfMissing(
      path.join(templateDir, "src", "component.tsx"),
      `import React from 'react';

export interface {{pascalCase name}}Props {
  heading?: string;
}

export const {{pascalCase name}}: React.FC<{{pascalCase name}}Props> = ({ heading = '{{name}} component' }) => {
  return <div>{heading}</div>;
};
`,
    );

    await this.writeFileIfMissing(
      path.join(templateDir, "src", "index.ts"),
      `export * from './component';
`,
    );

    await this.writeFileIfMissing(
      path.join(templateDir, "tests", "component.test.tsx"),
      `import React from 'react';
import { render } from '@testing-library/react';
import { {{pascalCase name}} } from '../src/component';

describe('{{name}} component', () => {
  it('renders without crashing', () => {
    render(<{{pascalCase name}} />);
  });
});
`,
    );
  }

  private async createDatabaseConnectorTemplate(
    templateDir: string,
  ): Promise<void> {
    await fs.ensureDir(templateDir);
    const template = {
      description: "A plugin template for database connectors with ORM support",
      category: "database",
      parameters: [
        {
          name: "name",
          type: "string" as const,
          description: "The name of the plugin",
          required: true,
        },
        {
          name: "databaseType",
          type: "choice" as const,
          description: "Database type",
          required: false,
          default: "postgresql",
          choices: ["postgresql", "mysql", "mongodb", "sqlite"],
        },
      ],
      files: [
        {
          source: "src/connector.ts",
          destination: "src/connector.ts",
          template: true,
        },
        {
          source: "src/models.ts",
          destination: "src/models.ts",
          template: true,
        },
        {
          source: "src/index.ts",
          destination: "src/index.ts",
          template: true,
        },
        {
          source: "tests/connector.test.ts",
          destination: "tests/connector.test.ts",
          template: true,
        },
      ],
      hooks: [],
    };

    await fs.writeJson(path.join(templateDir, "template.json"), template, {
      spaces: 2,
    });

    await this.writeFileIfMissing(
      path.join(templateDir, "src", "connector.ts"),
      `export class {{pascalCase name}}Connector {
  constructor(private readonly databaseType: string = '{{databaseType}}') {}

  async connect() {
    console.log('Connecting to', this.databaseType);
  }
}
`,
    );

    await this.writeFileIfMissing(
      path.join(templateDir, "src", "models.ts"),
      `export interface BaseModel {
  id: string;
}
`,
    );

    await this.writeFileIfMissing(
      path.join(templateDir, "src", "index.ts"),
      `export * from './connector';
export * from './models';
`,
    );

    await this.writeFileIfMissing(
      path.join(templateDir, "tests", "connector.test.ts"),
      `describe('{{name}} connector', () => {
  it('connects', async () => {
    expect(true).toBe(true);
  });
});
`,
    );
  }

  public async listTemplates(): Promise<PluginTemplate[]> {
    await this.ensureDefaultTemplates();

    if (this.templateCache.size > 0) {
      return Array.from(this.templateCache.values());
    }

    const templates: PluginTemplate[] = [];
    const templateDirs = await fs.readdir(this.templatesDir);

    for (const dir of templateDirs) {
      const template = await this.loadTemplate(dir);
      if (template) {
        templates.push(template);
        this.templateCache.set(template.name, template);
      }
    }

    return templates;
  }

  public async getTemplateInfo(
    templateName: string,
  ): Promise<PluginTemplate | undefined> {
    return this.getTemplate(templateName);
  }

  public async getTemplate(templateName: string): Promise<PluginTemplate> {
    const normalized = templateName || this.defaultTemplate;

    if (this.templateCache.has(normalized)) {
      return this.templateCache.get(normalized)!;
    }

    const template = await this.loadTemplate(normalized);
    if (template) {
      this.templateCache.set(normalized, template);
      return template;
    }

    if (normalized !== this.defaultTemplate) {
      this.logger.warn(
        `Template '${normalized}' not found. Falling back to '${this.defaultTemplate}'.`,
      );
      const fallback = await this.loadTemplate(this.defaultTemplate);
      if (fallback) {
        this.templateCache.set(this.defaultTemplate, fallback);
        return fallback;
      }
    }

    throw new Error(
      `Template '${normalized}' not found and default template is unavailable`,
    );
  }

  private async loadTemplate(
    name: string,
  ): Promise<PluginTemplate | undefined> {
    const templatePath = path.join(this.templatesDir, name);
    const manifestPath = path.join(templatePath, "template.json");

    if (!(await fs.pathExists(manifestPath))) {
      return undefined;
    }

    const manifest = await fs.readJson(manifestPath);
    return {
      name,
      description: manifest.description,
      category: manifest.category || "general",
      path: templatePath,
      parameters: manifest.parameters || [],
      files: manifest.files || [],
      hooks: manifest.hooks || [],
    };
  }

  private async createPlugin(
    pluginName: string,
    template: PluginTemplate,
    directory: string,
    options: CreatePluginOptions,
    parameters: Record<string, unknown>,
  ): Promise<void> {
    for (const file of template.files) {
      await this.processTemplateFile(
        file,
        template.path,
        directory,
        parameters,
      );
    }

    await this.generatePackageJson(pluginName, directory, parameters, options);
    await this.generateReadme(pluginName, directory, template, parameters);
    await this.generateUsage(pluginName, directory, template, parameters);

    this.logger.info(`Plugin '${pluginName}' created at ${directory}`);
  }

  private async validateDirectory(
    directory: string,
    name: string,
    force?: boolean,
  ): Promise<string> {
    const resolvedInput = path.resolve(directory);
    const targetDir =
      path.basename(resolvedInput) === name
        ? resolvedInput
        : path.join(resolvedInput, name);

    await fs.ensureDir(path.dirname(targetDir));

    const exists = await fs.pathExists(targetDir);
    if (exists) {
      const contents = await fs.readdir(targetDir);
      if (contents.length > 0 && !force) {
        throw new Error(
          `Target directory '${targetDir}' already exists. Use --force to overwrite.`,
        );
      }
      if (force) {
        await fs.emptyDir(targetDir);
      }
    } else {
      await fs.ensureDir(targetDir);
    }

    return targetDir;
  }

  private toPascalCase(value: string): string {
    return value
      .replace(/[-_\s]+(.)?/g, (_match, chr) => (chr ? chr.toUpperCase() : ""))
      .replace(/^(.)/, (match: string) => match.toUpperCase());
  }

  private toCamelCase(value: string): string {
    const pascal = this.toPascalCase(value);
    return pascal.charAt(0).toLowerCase() + pascal.slice(1);
  }

  private toKebabCase(value: string): string {
    return value
      .replace(/([a-z])([A-Z])/g, "$1-$2")
      .replace(/\s+/g, "-")
      .toLowerCase();
  }

  private toSnakeCase(value: string): string {
    return value
      .replace(/([a-z])([A-Z])/g, "$1_$2")
      .replace(/[-\s]+/g, "_")
      .toLowerCase();
  }

  private toTitleCase(value: string): string {
    return value
      .replace(/[-_]/g, " ")
      .replace(/\b\w/g, char => char.toUpperCase());
  }

  private toPackageName(name: string): string {
    const sanitized = name.toLowerCase().replace(/[^a-z0-9-]/g, "-");
    return sanitized.replace(/--+/g, "-");
  }

  private describeTemplateParameters(parameters?: TemplateParameter[]): string {
    if (!parameters || parameters.length === 0) {
      return "This template does not require additional configuration.";
    }

    const rows = parameters.map(
      param =>
        `- **${param.name}** (${param.type})${param.required ? " – required" : ""}: ${param.description}`,
    );

    return rows.join("\n");
  }

  private getTemplateKeyword(parameters: Record<string, unknown>): string {
    const candidateKeys = ["template", "category", "type", "language", "kind"];

    for (const key of candidateKeys) {
      const value = parameters[key];
      if (typeof value === "string" && value.trim().length > 0) {
        return value.trim().toLowerCase();
      }
    }

    return "plugin";
  }

  private async writeFileIfMissing(
    filePath: string,
    content: string,
  ): Promise<void> {
    if (await fs.pathExists(filePath)) {
      return;
    }

    await fs.ensureDir(path.dirname(filePath));
    await fs.writeFile(filePath, content);
  }
}
