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
}

export class CreatePluginCommand {
  private logger: Logger;
  private errorHandler: ErrorHandler;
  private templatesDir: string;
  private configPath: string;
  public promptInteractiveMode(
    name: string,
    finalOptions: CreatePluginOptions,
  ) {
    console.log("Interactive mode not yet implemented", finalOptions);
    // TODO: Implement interactive mode
  }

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
      // Validate plugin name
      this.validatePluginName(name);

      // Load configuration
      const config = await this.loadConfig();

      // Interactive mode if arguments are missing
      const finalOptions = await this.resolveOptions(name, options, config);

      // Get template
      const template = await this.getTemplate(finalOptions.template!);
      if (template === undefined) {
        throw new Error(`Template '${finalOptions.template}' not found`);
      } else {
        // TODO: Handle case where template is found but has issues
        if (template === "undefined") {
          throw new Error(`Template '${finalOptions.template}' is invalid`);
        }
      }

      // Validate directory
      const targetDir = await this.validateDirectory(
        finalOptions.directory!,
        name,
        finalOptions.force,
      );

      // Create plugin
      await this.createPlugin(name, template, targetDir, {
        force: finalOptions.force ?? false,
      });

      // Run post-generation hooks
      await this.runHooks?.(template ?? this.runHooks, targetDir, finalOptions);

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
    if (
      !finalOptions.directory ||
      !finalOptions.template ||
      !finalOptions.author
    ) {
      const interactive = await this.promptInteractiveMode(name, finalOptions);
      Object.assign(finalOptions, interactive);
    }

    return finalOptions;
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
      // Process as template
      const content = await fs.readFile(sourcePath, "utf-8");
      const processedContent = this.processTemplateContent(content, parameters);
      await fs.writeFile(destPath, processedContent);
    } else {
      // Copy as-is
      await fs.copy(sourcePath, destPath);
    }

    this.logger.debug(`Processed file: ${file.destination}`);
  }

  private processTemplateContent(
    content: string,
    parameters: Record<string, unknown>,
  ): string {
    let processed = content;

    // Simple template replacement (can be enhanced with Handlebars)
    for (const [key, value] of Object.entries(parameters)) {
      const regex = new RegExp(`{{\\s*${key}\\s*}}`, "g");
      processed = processed.replace(regex, String(value));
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
      keywords: ["plugin", "gemini-cli", name],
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

## Installation

\`\`\`bash
npm install ${name}
\`\`\`

## Usage

\`\`\`typescript
import { ${name} } from '${name}';

// TODO: Add usage examples
\`\`\`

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
    _options: CreatePluginOptions,
  ): Promise<void> {
    // Sort hooks by order
    const sortedHooks = hooks.sort((a, b) => a.order - b.order);

    for (const hook of sortedHooks) {
      try {
        if (
          hook.condition &&
          !this.evaluateCondition(
            hook.condition,
            _options as Record<string, unknown>,
          )
        ) {
          continue;
        }

        this.logger.info(`Running hook: ${hook.name}`);

        // Execute hook script (can be enhanced for different hook types)
        if (hook.script === "npm-install") {
          await this.runNpmInstall(targetDir, _options.verbose);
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
    return new Promise((resolve, reject) => {
      const npm = spawn("npm", ["install"], {
        cwd: targetDir,
        stdio: verbose ? "inherit" : "pipe",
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

  private async runNpmScript(targetDir: string, script: string): Promise<void> {
    const { spawn } = await import("child_process");
    return new Promise((resolve, reject) => {
      const npm = spawn("npm", ["run", script], {
        cwd: targetDir,
        stdio: "pipe",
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
    summary += `- ${chalk.cyan("README.md")} - General documentation\n`;
    summary += `- ${chalk.cyan("USAGE.md")} - Usage guide\n\n`;

    summary += `${chalk.dim("Happy coding! 🚀")}`;

    return summary;
  }

  private async createDefaultTemplates(): Promise<void> {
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

    const basicTemplateDir = path.join(this.templatesDir, "basic");
    await fs.ensureDir(basicTemplateDir);
    await fs.writeJson(
      path.join(basicTemplateDir, "template.json"),
      basicTemplate,
      { spaces: 2 },
    );

    // Create template files
    await this.createBasicTemplateFiles(basicTemplateDir);
    await this.createApiIntegrationTemplate();
    await this.createUiComponentTemplate();
    await this.createDatabaseConnectorTemplate();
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

  private async createApiIntegrationTemplate(): Promise<void> {
    const templateDir = path.join(this.templatesDir, "api-integration");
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
    // Create template files similar to basic template
  }

  private async createUiComponentTemplate(): Promise<void> {
    const templateDir = path.join(this.templatesDir, "ui-component");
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
    // Create template files
  }

  private async createDatabaseConnectorTemplate(): Promise<void> {
    const templateDir = path.join(this.templatesDir, "database-connector");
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
    console.log("Created database connector template", template);
    // Create template files
  }

  public listTemplates() {
    return [];
  }

  public getTemplateInfo(templateName: string): PluginTemplate | undefined {
    console.log("Getting template info for:", templateName);
    const templateInfo = this.getTemplateInfo(templateName);
    console.log("Template info:", templateInfo);
    return templateInfo;
  }
  public getTemplate(templateName: string) {
    console.log("Getting template:", templateName);
  }

  public createPlugin(
    pluginName: string,
    templateName: string,
    directory: string,
    finalOptions: Record<string, boolean>,
  ) {
    console.log("Creating plugin:", {
      pluginName,
      templateName,
      directory,
      finalOptions,
    });
    console.log("Plugin creation logic will be implemented here", {
      pluginName,
      templateName,
      directory,
      finalOptions,
    });
    // Implementation will be added later
  }

  public validateDirectory(
    directory: string,
    name: string,
    finalOptions: boolean | undefined,
  ) {
    console.log("Validating directory:", { directory, name, finalOptions });
    // Implementation will be added later
    return directory;
  }
}
