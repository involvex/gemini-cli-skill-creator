import { Logger } from "../utils/Logger";
import * as Handlebars from "handlebars";
import * as fs from "fs-extra";
import * as path from "path";

export interface SkillTemplate {
  name: string;
  description: string;
  path: string;
  parameters: TemplateParameter[];
  category?: string;
  tags?: string[];
  version?: string;
  author?: string;
  dependencies?: TemplateDependency[];
  apiIntegrations?: ApiIntegration[];
  postGenerationScripts?: string[];
  validationRules?: ValidationRule[];
}

export interface TemplateDependency {
  name: string;
  version?: string;
  type: "npm" | "git" | "local" | "template";
  optional?: boolean;
}

export interface ApiIntegration {
  name: string;
  type: "rest" | "graphql" | "websocket" | "sdk";
  endpoint?: string;
  authentication?: {
    type: "api-key" | "oauth" | "basic";
    envVar?: string;
  };
  description?: string;
}

export interface ValidationRule {
  field: string;
  rule: "required" | "pattern" | "length" | "custom";
  value?: string | number;
  message?: string;
}

export interface TemplateParameter {
  name: string;
  type: "string" | "number" | "boolean" | "choice";
  description: string;
  required: boolean;
  default?: string | number | boolean;
  choices?: string[];
  validation?: {
    pattern?: string;
    min?: number;
    max?: number;
    custom?: string;
  };
}

export class SkillTemplateManager {
  private templatesDir: string;
  private cacheDir: string;
  private logger: Logger;
  private templateCache: Map<string, SkillTemplate> = new Map();
  private handlebarsCache: Map<string, Handlebars.TemplateDelegate> = new Map();

  constructor(templatesDir: string, cacheDir: string, logger: Logger) {
    this.templatesDir = templatesDir;
    this.cacheDir = cacheDir;
    this.logger = logger;
  }

  public async listTemplates(): Promise<SkillTemplate[]> {
    if (this.templateCache.size > 0) {
      return Array.from(this.templateCache.values());
    }

    const templates: SkillTemplate[] = [];

    try {
      const templateDirs = await fs.readdir(this.templatesDir);

      for (const dir of templateDirs) {
        const templatePath = path.join(this.templatesDir, dir);
        const stat = await fs.stat(templatePath);

        if (stat.isDirectory()) {
          const template = await this.loadTemplate(dir, templatePath);
          if (template) {
            templates.push(template);
            this.templateCache.set(dir, template);
          }
        }
      }
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to list templates: ${errorMessage}`);
    }

    return templates;
  }

  private async loadTemplate(
    name: string,
    templatePath: string,
  ): Promise<SkillTemplate | null> {
    try {
      const configPath = path.join(templatePath, "template.json");
      const configExists = await fs.pathExists(configPath);

      if (!configExists) {
        this.logger.warn(`Template config not found: ${configPath}`);
        return null;
      }

      const configContent = await fs.readFile(configPath, "utf-8");
      const config = JSON.parse(configContent);

      return {
        name,
        description: config.description || "",
        path: templatePath,
        parameters: config.parameters || [],
        category: config.category || "general",
        tags: config.tags || [],
        version: config.version || "1.0.0",
        author: config.author,
        dependencies: config.dependencies || [],
        apiIntegrations: config.apiIntegrations || [],
        postGenerationScripts: config.postGenerationScripts || [],
        validationRules: config.validationRules || [],
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to load template ${name}: ${errorMessage}`);
      return null;
    }
  }

  public async createSkillFromTemplate(
    templateName: string,
    skillName: string,
    outputPath: string,
    parameters: Record<string, string | number | boolean> = {},
  ): Promise<void> {
    const template = await this.getTemplate(templateName);
    if (!template) {
      throw new Error(`Template '${templateName}' not found`);
    }

    // Validate parameters
    this.validateParameters(template.parameters, parameters);

    // Merge with defaults
    const finalParams = this.mergeDefaults(template.parameters, parameters);

    // Create skill directory
    await fs.ensureDir(outputPath);

    // Copy template files and render templates
    await this.renderTemplate(template, finalParams, outputPath);

    this.logger.info(
      `Skill '${skillName}' created from template '${templateName}'`,
    );
  }

  public async getTemplate(name: string): Promise<SkillTemplate | null> {
    if (this.templateCache.has(name)) {
      return this.templateCache.get(name)!;
    }

    const templatePath = path.join(this.templatesDir, name);
    return await this.loadTemplate(name, templatePath);
  }

  private validateParameters(
    templateParams: TemplateParameter[],
    providedParams: Record<string, string | number | boolean>,
  ): void {
    const requiredParams = templateParams.filter(p => p.required);
    const missingParams = requiredParams.filter(
      p => !(p.name in providedParams),
    );

    if (missingParams.length > 0) {
      throw new Error(
        `Missing required parameters: ${missingParams.map(p => p.name).join(", ")}`,
      );
    }

    // Validate parameter types and choices
    for (const param of templateParams) {
      if (param.name in providedParams) {
        const value = providedParams[param.name];
        this.validateParameterValue(param, value);
      }
    }
  }

  private validateParameterValue(
    param: TemplateParameter,
    value: string | number | boolean,
  ): void {
    switch (param.type) {
      case "string":
        if (typeof value !== "string") {
          throw new Error(`Parameter '${param.name}' must be a string`);
        }
        break;
      case "number":
        if (typeof value !== "number") {
          throw new Error(`Parameter '${param.name}' must be a number`);
        }
        break;
      case "boolean":
        if (typeof value !== "boolean") {
          throw new Error(`Parameter '${param.name}' must be a boolean`);
        }
        break;
      case "choice":
        if (typeof value !== "string" || !param.choices?.includes(value)) {
          throw new Error(
            `Parameter '${param.name}' must be one of: ${param.choices?.join(", ")}`,
          );
        }
        break;
    }
  }

  private mergeDefaults(
    templateParams: TemplateParameter[],
    providedParams: Record<string, string | number | boolean>,
  ): Record<string, string | number | boolean> {
    const result: Record<string, string | number | boolean> = {
      ...providedParams,
    };

    for (const param of templateParams) {
      if (!(param.name in result) && param.default !== undefined) {
        result[param.name] = param.default;
      }
    }

    return result;
  }

  private async renderTemplate(
    template: SkillTemplate,
    parameters: Record<string, string | number | boolean>,
    outputPath: string,
  ): Promise<void> {
    const templateFiles = await fs.readdir(template.path);

    for (const file of templateFiles) {
      if (file === "template.json") continue;

      const sourcePath = path.join(template.path, file);
      const stat = await fs.stat(sourcePath);

      if (stat.isDirectory()) {
        // Recursively copy directories
        const outputDir = path.join(outputPath, file);
        await fs.copy(sourcePath, outputDir);
      } else {
        // Render template files
        const outputFile = path.join(outputPath, file);
        await this.renderFile(sourcePath, outputFile, parameters);
      }
    }
  }

  private async renderFile(
    sourcePath: string,
    outputPath: string,
    parameters: Record<string, string | number | boolean>,
  ): Promise<void> {
    const content = await fs.readFile(sourcePath, "utf-8");

    // Check if file is a template (contains Handlebars syntax)
    if (content.includes("{{")) {
      const template = this.getCompiledTemplate(sourcePath, content);
      const rendered = template(parameters);
      await fs.writeFile(outputPath, rendered);
    } else {
      // Copy file as-is
      await fs.copy(sourcePath, outputPath);
    }
  }

  private getCompiledTemplate(
    filePath: string,
    content: string,
  ): Handlebars.TemplateDelegate {
    if (this.handlebarsCache.has(filePath)) {
      return this.handlebarsCache.get(filePath)!;
    }

    const template = Handlebars.compile(content);
    this.handlebarsCache.set(filePath, template);
    return template;
  }

  public async searchTemplates(query: string): Promise<SkillTemplate[]> {
    const allTemplates = await this.listTemplates();

    return allTemplates.filter(
      template =>
        template.name.toLowerCase().includes(query.toLowerCase()) ||
        template.description.toLowerCase().includes(query.toLowerCase()) ||
        template.tags?.some(tag =>
          tag.toLowerCase().includes(query.toLowerCase()),
        ),
    );
  }

  public clearCache(): void {
    this.templateCache.clear();
    this.handlebarsCache.clear();
    this.logger.info("Template cache cleared");
  }
}
