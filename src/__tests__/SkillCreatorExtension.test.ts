import { SkillCreatorExtension } from "../SkillCreatorExtension";
import * as fs from "fs-extra";
import * as path from "path";

jest.mock("fs-extra");
jest.mock("chalk", () => ({
  red: jest.fn((text: string) => text),
  yellow: jest.fn((text: string) => text),
}));

describe("SkillCreatorExtension", () => {
  let extension: SkillCreatorExtension;
  const mockConfig = {
    templatesDir: "/mock/templates",
    skillsDir: "/mock/skills",
    pluginsDir: "/mock/plugins",
    cacheDir: "/mock/cache",
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (fs.ensureDir as any).mockResolvedValue(undefined);
    (fs.readdir as any).mockResolvedValue([]);
    (fs.readFile as any).mockResolvedValue(
      "---\nname: test-skill\ndescription: A test skill\n---\n\n# Test Skill\n",
    );
    extension = new SkillCreatorExtension(mockConfig);
  });

  afterEach(async () => {
    await extension.shutdown();
  });

  describe("initialization", () => {
    it("should initialize with default config", async () => {
      const defaultExtension = new SkillCreatorExtension();
      expect(defaultExtension.getConfig()).toBeDefined();
      await defaultExtension.shutdown();
    });

    it("should create necessary directories", async () => {
      expect(fs.ensureDir).toHaveBeenCalledWith(mockConfig.templatesDir);
      expect(fs.ensureDir).toHaveBeenCalledWith(mockConfig.skillsDir);
      expect(fs.ensureDir).toHaveBeenCalledWith(mockConfig.pluginsDir);
      expect(fs.ensureDir).toHaveBeenCalledWith(mockConfig.cacheDir);
    });
  });

  describe("command execution", () => {
    it("should handle create-skill command with missing template", async () => {
      const result = await extension.executeCommand("create-skill", [
        "test-skill",
      ]);
      expect(result).toContain("Template 'basic' not found");
    });

    it("should execute list-templates command", async () => {
      const result = await extension.executeCommand("list-templates");
      expect(result).toContain("No templates available");
    });

    it("should handle unknown commands", async () => {
      const result = await extension.executeCommand("unknown-command");
      expect(result).toContain("Unknown command: unknown-command");
    });
  });

  describe("skill validation", () => {
    it("should validate existing skill", async () => {
      (fs.pathExists as jest.Mock).mockResolvedValue(true);
      const result = await extension.executeCommand("validate-skill", [
        "test-skill",
      ]);
      expect(result).toContain("is valid");
    });

    it("should fail validation for missing SKILL.md", async () => {
      (fs.pathExists as jest.Mock).mockResolvedValue(false);
      const result = await extension.executeCommand("validate-skill", [
        "invalid-skill",
      ]);
      expect(result).toContain("validation errors");
    });
  });
});
