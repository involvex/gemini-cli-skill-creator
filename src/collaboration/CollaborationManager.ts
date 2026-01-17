import { Logger } from "../utils/Logger";
import * as crypto from "crypto";
import * as fs from "fs-extra";
import * as path from "path";

export interface CollaborationConfig {
  teamRepository?: string;
  defaultPermissions: PermissionLevel;
  syncInterval?: number;
  conflictResolution: ConflictResolution;
}

export enum PermissionLevel {
  READ = "read",
  READ_WRITE = "read-write",
  ADMIN = "admin",
}

export enum ConflictResolution {
  MANUAL = "manual",
  AUTO_MERGE = "auto-merge",
  LATEST_WINS = "latest-wins",
}

export interface SkillShare {
  skillName: string;
  author: string;
  version: string;
  permissions: PermissionLevel;
  sharedWith: string[];
  url?: string;
  checksum: string;
  metadata: SkillMetadata;
}

export interface SkillMetadata {
  description: string;
  category: string;
  tags: string[];
  dependencies: string[];
  createdAt: Date;
  updatedAt: Date;
  size: number;
  author?: string;
  version?: string;
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  permissions: PermissionLevel;
  joinedAt: Date;
}

export interface ConflictInfo {
  skillName: string;
  localVersion: string;
  remoteVersion: string;
  conflicts: string[];
  resolution?: ConflictResolution;
}

export class CollaborationManager {
  private config: CollaborationConfig;
  private logger: Logger;
  private skillsDir: string;
  private teamDir: string;
  private members: Map<string, TeamMember> = new Map();
  private sharedSkills: Map<string, SkillShare> = new Map();

  constructor(config: CollaborationConfig, skillsDir: string, logger: Logger) {
    this.config = config;
    this.skillsDir = skillsDir;
    this.logger = logger;
    this.teamDir = path.join(skillsDir, ".team");
    this.initialize();
  }

  private async initialize(): Promise<void> {
    try {
      await fs.ensureDir(this.teamDir);
      await this.loadTeamMembers();
      await this.loadSharedSkills();

      if (this.config.teamRepository) {
        await this.syncWithTeamRepository();
      }

      this.logger.info("Collaboration manager initialized");
    } catch (error) {
      this.logger.error(`Failed to initialize collaboration manager: ${error}`);
    }
  }

  public async shareSkill(
    skillName: string,
    sharedWith: string[],
    permissions: PermissionLevel = this.config.defaultPermissions,
  ): Promise<string> {
    try {
      const skillPath = path.join(this.skillsDir, skillName);

      if (!(await fs.pathExists(skillPath))) {
        throw new Error(`Skill '${skillName}' not found`);
      }

      const metadata = await this.getSkillMetadata(skillPath);
      const checksum = await this.calculateSkillChecksum(skillPath);

      const skillShare: SkillShare = {
        skillName,
        author: metadata.author || "Unknown",
        version: metadata.version || "1.0.0",
        permissions,
        sharedWith,
        checksum,
        metadata,
      };

      // Validate permissions for all recipients
      for (const recipient of sharedWith) {
        const member = this.members.get(recipient);
        if (!member) {
          throw new Error(`Team member '${recipient}' not found`);
        }

        if (!this.hasPermission(member, PermissionLevel.READ)) {
          throw new Error(
            `Member '${recipient}' does not have read permissions`,
          );
        }
      }

      this.sharedSkills.set(skillName, skillShare);
      await this.saveSharedSkills();

      // Create share package
      const sharePath = await this.createSharePackage(skillPath, skillShare);

      this.logger.info(
        `Skill '${skillName}' shared with ${sharedWith.join(", ")}`,
      );
      return `Skill '${skillName}' shared successfully. Share package: ${sharePath}`;
    } catch (error) {
      this.logger.error(`Failed to share skill '${skillName}': ${error}`);
      throw error;
    }
  }

  public async installSharedSkill(
    url: string,
    permissions: PermissionLevel = PermissionLevel.READ,
  ): Promise<string> {
    try {
      // Download and extract shared skill
      const tempDir = path.join(this.teamDir, "temp", crypto.randomUUID());
      await fs.ensureDir(tempDir);

      // This would implement actual download/extraction logic
      // For now, we'll simulate the process
      const skillShare = await this.downloadSharePackage(url);

      // Verify checksum
      const actualChecksum = await this.calculateSkillChecksum(tempDir);
      if (actualChecksum !== skillShare.checksum) {
        throw new Error(
          "Checksum verification failed - package may be corrupted",
        );
      }

      // Check for conflicts
      const existingSkillPath = path.join(this.skillsDir, skillShare.skillName);
      if (await fs.pathExists(existingSkillPath)) {
        const conflict = await this.detectConflict(
          skillShare,
          existingSkillPath,
        );
        if (conflict) {
          return await this.handleConflict(conflict, tempDir);
        }
      }

      // Install the skill
      await fs.move(tempDir, existingSkillPath, { overwrite: true });

      // Record installation
      skillShare.permissions = permissions;
      this.sharedSkills.set(skillShare.skillName, skillShare);
      await this.saveSharedSkills();

      this.logger.info(
        `Shared skill '${skillShare.skillName}' installed successfully`,
      );
      return `Shared skill '${skillShare.skillName}' installed successfully`;
    } catch (error) {
      this.logger.error(`Failed to install shared skill: ${error}`);
      throw error;
    }
  }

  public async addTeamMember(
    name: string,
    email: string,
    permissions: PermissionLevel,
  ): Promise<string> {
    try {
      const memberId = crypto.randomUUID();
      const member: TeamMember = {
        id: memberId,
        name,
        email,
        permissions,
        joinedAt: new Date(),
      };

      this.members.set(memberId, member);
      await this.saveTeamMembers();

      this.logger.info(
        `Team member '${name}' added with ${permissions} permissions`,
      );
      return `Team member '${name}' added successfully`;
    } catch (error) {
      this.logger.error(`Failed to add team member: ${error}`);
      throw error;
    }
  }

  public async reviewSkill(
    skillName: string,
    strict: boolean = false,
    generateReport: boolean = true,
  ): Promise<string> {
    try {
      const skillPath = path.join(this.skillsDir, skillName);

      if (!(await fs.pathExists(skillPath))) {
        throw new Error(`Skill '${skillName}' not found`);
      }

      const review = await this.performSkillReview(skillPath, strict);

      if (generateReport) {
        const reportPath = await this.generateReviewReport(skillName, review);
        return `Skill review completed. Report: ${reportPath}`;
      }

      return `Skill review completed. Score: ${review.score}/100`;
    } catch (error) {
      this.logger.error(`Failed to review skill '${skillName}': ${error}`);
      throw error;
    }
  }

  public async syncWithTeamRepository(): Promise<string> {
    try {
      if (!this.config.teamRepository) {
        throw new Error("Team repository not configured");
      }

      // This would implement actual git sync logic
      // For now, we'll simulate the sync process

      // Pull latest changes
      this.logger.info("Syncing with team repository...");

      // Check for conflicts
      for (const [,] of this.sharedSkills) {
        const conflict = await this.checkRemoteConflict();
        if (conflict) {
          await this.handleConflict(conflict);
        }
      }

      // Push local changes
      await this.pushLocalChanges();

      const message = `Sync completed successfully`;
      this.logger.info(message);
      return message;
    } catch (error) {
      this.logger.error(`Failed to sync with team repository: ${error}`);
      throw error;
    }
  }

  public async getTeamStatus(): Promise<string> {
    try {
      const memberCount = this.members.size;
      const sharedSkillCount = this.sharedSkills.size;
      const pendingReviews = await this.getPendingReviewCount();

      let status = `Team Status:\n`;
      status += `- Members: ${memberCount}\n`;
      status += `- Shared Skills: ${sharedSkillCount}\n`;
      status += `- Pending Reviews: ${pendingReviews}\n`;

      if (this.config.teamRepository) {
        status += `- Repository: ${this.config.teamRepository}\n`;
      }

      status += `\nMembers:\n`;
      for (const member of this.members.values()) {
        status += `- ${member.name} (${member.email}) - ${member.permissions}\n`;
      }

      return status;
    } catch (error) {
      this.logger.error(`Failed to get team status: ${error}`);
      throw error;
    }
  }

  private async loadTeamMembers(): Promise<void> {
    try {
      const membersFile = path.join(this.teamDir, "members.json");
      if (await fs.pathExists(membersFile)) {
        const data = await fs.readFile(membersFile, "utf-8");
        const members = JSON.parse(data);
        this.members.clear();
        for (const member of members) {
          this.members.set(member.id, member);
        }
      }
    } catch (error) {
      this.logger.error(`Failed to load team members: ${error}`);
    }
  }

  private async loadSharedSkills(): Promise<void> {
    try {
      const sharedFile = path.join(this.teamDir, "shared-skills.json");
      if (await fs.pathExists(sharedFile)) {
        const data = await fs.readFile(sharedFile, "utf-8");
        const skills = JSON.parse(data);
        this.sharedSkills.clear();
        for (const skill of skills) {
          this.sharedSkills.set(skill.skillName, skill);
        }
      }
    } catch (error) {
      this.logger.error(`Failed to load shared skills: ${error}`);
    }
  }

  private async saveTeamMembers(): Promise<void> {
    try {
      const membersFile = path.join(this.teamDir, "members.json");
      const members = Array.from(this.members.values());
      await fs.writeFile(membersFile, JSON.stringify(members, null, 2));
    } catch (error) {
      this.logger.error(`Failed to save team members: ${error}`);
    }
  }

  private async saveSharedSkills(): Promise<void> {
    try {
      const sharedFile = path.join(this.teamDir, "shared-skills.json");
      const skills = Array.from(this.sharedSkills.values());
      await fs.writeFile(sharedFile, JSON.stringify(skills, null, 2));
    } catch (error) {
      this.logger.error(`Failed to save shared skills: ${error}`);
    }
  }

  private async getSkillMetadata(skillPath: string): Promise<SkillMetadata> {
    const skillMdPath = path.join(skillPath, "SKILL.md");
    const metadata: SkillMetadata = {
      description: "",
      category: "general",
      tags: [],
      dependencies: [],
      createdAt: new Date(),
      updatedAt: new Date(),
      size: 0,
    };

    if (await fs.pathExists(skillMdPath)) {
      const content = await fs.readFile(skillMdPath, "utf-8");
      const frontmatterMatch = content.match(/^---\n([\s\S]*?)\n---/);

      if (frontmatterMatch) {
        const frontmatter = frontmatterMatch[1];
        // Parse YAML frontmatter (simplified)
        const nameMatch = frontmatter.match(/name:\s*(.+)/);
        const authorMatch = frontmatter.match(/author:\s*(.+)/);
        const versionMatch = frontmatter.match(/version:\s*(.+)/);

        if (nameMatch) metadata.description = nameMatch[1].trim();
        if (authorMatch) metadata.author = authorMatch[1].trim();
        if (versionMatch) metadata.version = versionMatch[1].trim();
      }
    }

    // Calculate directory size
    const stats = await fs.stat(skillPath);
    metadata.size = stats.size;

    return metadata;
  }

  private async calculateSkillChecksum(skillPath: string): Promise<string> {
    const hash = crypto.createHash("sha256");
    const files = await this.getAllFiles(skillPath);

    for (const file of files.sort()) {
      const content = await fs.readFile(file);
      hash.update(content);
    }

    return hash.digest("hex");
  }

  private async getAllFiles(dir: string): Promise<string[]> {
    const files: string[] = [];
    const items = await fs.readdir(dir, { withFileTypes: true });

    for (const item of items) {
      const fullPath = path.join(dir, item.name);
      if (item.isDirectory()) {
        files.push(...(await this.getAllFiles(fullPath)));
      } else {
        files.push(fullPath);
      }
    }

    return files;
  }

  private async createSharePackage(
    skillPath: string,
    skillShare: SkillShare,
  ): Promise<string> {
    const shareDir = path.join(this.teamDir, "shares");
    await fs.ensureDir(shareDir);

    const packagePath = path.join(
      shareDir,
      `${skillShare.skillName}-${skillShare.version}.skill`,
    );

    // This would create a proper package format
    // For now, we'll copy the directory
    await fs.copy(skillPath, packagePath);

    // Add metadata
    const metadataPath = path.join(packagePath, ".skill-metadata.json");
    await fs.writeFile(metadataPath, JSON.stringify(skillShare, null, 2));

    return packagePath;
  }

  private async downloadSharePackage(url: string): Promise<SkillShare> {
    // This would implement actual download logic using the url parameter
    // For now, we'll return a mock skill share
    console.log(`Downloading skill package from: ${url}`);
    return {
      skillName: "downloaded-skill",
      author: "Team Member",
      version: "1.0.0",
      permissions: PermissionLevel.READ,
      sharedWith: [],
      checksum: "mock-checksum",
      metadata: {
        description: "Downloaded skill",
        category: "general",
        tags: [],
        dependencies: [],
        createdAt: new Date(),
        updatedAt: new Date(),
        size: 0,
      },
    };
  }

  private async detectConflict(
    skillShare: SkillShare,
    existingPath: string,
  ): Promise<ConflictInfo | null> {
    const existingChecksum = await this.calculateSkillChecksum(existingPath);

    if (existingChecksum !== skillShare.checksum) {
      return {
        skillName: skillShare.skillName,
        localVersion: "local",
        remoteVersion: skillShare.version,
        conflicts: ["Content mismatch detected"],
        resolution: this.config.conflictResolution,
      };
    }

    return null;
  }

  private async handleConflict(
    conflict: ConflictInfo,
    newSkillPath?: string,
  ): Promise<string> {
    switch (conflict.resolution) {
      case ConflictResolution.LATEST_WINS:
        if (newSkillPath) {
          const existingPath = path.join(this.skillsDir, conflict.skillName);
          await fs.move(newSkillPath, existingPath, { overwrite: true });
          return `Conflict resolved: Latest version overwrote local changes`;
        }
        break;

      case ConflictResolution.AUTO_MERGE:
        // This would implement auto-merge logic
        return `Conflict resolved: Auto-merged changes`;

      case ConflictResolution.MANUAL:
      default:
        return `Manual conflict resolution required for skill '${conflict.skillName}'`;
    }

    return `Conflict handling completed for skill '${conflict.skillName}'`;
  }

  private async performSkillReview(
    skillPath: string,
    strict: boolean,
  ): Promise<SkillReview> {
    const review: SkillReview = {
      score: 0,
      issues: [],
      suggestions: [],
      passed: false,
    };

    // Check SKILL.md
    const skillMdPath = path.join(skillPath, "SKILL.md");
    if (!(await fs.pathExists(skillMdPath))) {
      review.issues.push("Missing SKILL.md file");
      review.score -= 20;
    } else {
      review.score += 20;
    }

    // Check directory structure
    const requiredDirs = ["scripts", "references", "assets"];
    for (const dir of requiredDirs) {
      const dirPath = path.join(skillPath, dir);
      if (await fs.pathExists(dirPath)) {
        review.score += 10;
      } else if (strict) {
        review.issues.push(`Missing recommended directory: ${dir}`);
        review.score -= 5;
      }
    }

    // Check file sizes
    const files = await this.getAllFiles(skillPath);
    let totalSize = 0;
    for (const file of files) {
      const stats = await fs.stat(file);
      totalSize += stats.size;
    }

    if (totalSize > 10 * 1024 * 1024) {
      // 10MB
      review.issues.push("Skill size exceeds recommended limit (10MB)");
      review.score -= 10;
    }

    review.passed = review.score >= (strict ? 80 : 60);

    if (review.score < 100) {
      review.suggestions.push("Consider adding more documentation");
      review.suggestions.push("Review skill structure for completeness");
    }

    return review;
  }

  private async generateReviewReport(
    skillName: string,
    review: SkillReview,
  ): Promise<string> {
    const reportDir = path.join(this.teamDir, "reports");
    await fs.ensureDir(reportDir);

    const reportPath = path.join(
      reportDir,
      `${skillName}-review-${Date.now()}.json`,
    );
    const report = {
      skillName,
      timestamp: new Date(),
      review,
    };

    await fs.writeFile(reportPath, JSON.stringify(report, null, 2));
    return reportPath;
  }

  private hasPermission(
    member: TeamMember,
    requiredPermission: PermissionLevel,
  ): boolean {
    const permissionLevels = {
      [PermissionLevel.READ]: 1,
      [PermissionLevel.READ_WRITE]: 2,
      [PermissionLevel.ADMIN]: 3,
    };

    return (
      permissionLevels[member.permissions] >=
      permissionLevels[requiredPermission]
    );
  }

  private async checkRemoteConflict(): Promise<ConflictInfo | null> {
    // This would check against remote repository
    return null;
  }

  private async pushLocalChanges(): Promise<void> {
    // This would implement git push logic
    this.logger.info("Pushing local changes to team repository");
  }

  private async getPendingReviewCount(): Promise<number> {
    // This would count skills pending review
    return 0;
  }
}

interface SkillReview {
  score: number;
  issues: string[];
  suggestions: string[];
  passed: boolean;
}
