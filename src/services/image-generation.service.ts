/**
 * Image Generation Service
 * Manages image generation using Cursor agent capabilities
 */

import { promises as fs } from 'fs';
import path from 'path';
import { cursorAgentService } from './cursor-agent.service.js';

export interface ImageGenerationRequest {
  prompt: string;
  referenceImage?: string; // Path to reference image
  style?: string;
  size?: 'small' | 'medium' | 'large';
}

export interface ImageGenerationResult {
  success: boolean;
  imagePath?: string;
  error?: string;
}

export class ImageGenerationService {
  private assetsDir: string;

  constructor(assetsDir: string = 'assets') {
    this.assetsDir = assetsDir;
  }

  /**
   * Generate image using Cursor agent
   */
  async generateImage(
    workspacePath: string,
    request: ImageGenerationRequest
  ): Promise<ImageGenerationResult> {
    try {
      // Build prompt for image generation
      const imagePrompt = this.buildImagePrompt(request);

      // Ensure assets directory exists
      const assetsPath = path.join(workspacePath, this.assetsDir);
      await fs.mkdir(assetsPath, { recursive: true });

      // Generate image using agent
      const response = await cursorAgentService.spawnAgentAndCollectResponse(
        imagePrompt,
        workspacePath,
        {
          timeout: 5 * 60 * 1000, // 5 minutes for image generation
        }
      );

      const responseText = typeof response === 'string' ? response : response.text;

      // Extract image path from response
      const imagePath = this.extractImagePath(responseText, assetsPath);

      if (imagePath) {
        return {
          success: true,
          imagePath,
        };
      } else {
        return {
          success: false,
          error: 'Image path not found in agent response',
        };
      }
    } catch (error: any) {
      return {
        success: false,
        error: error.message || 'Failed to generate image',
      };
    }
  }

  /**
   * Save image to assets folder
   */
  async saveImage(
    workspacePath: string,
    imageData: Buffer | string,
    filename: string
  ): Promise<string> {
    const assetsPath = path.join(workspacePath, this.assetsDir);
    await fs.mkdir(assetsPath, { recursive: true });

    const imagePath = path.join(assetsPath, filename);

    if (typeof imageData === 'string') {
      // Assume base64 or file path
      if (imageData.startsWith('data:')) {
        // Base64 data URL
        const base64Data = imageData.split(',')[1];
        await fs.writeFile(imagePath, Buffer.from(base64Data, 'base64'));
      } else {
        // File path - copy it
        await fs.copyFile(imageData, imagePath);
      }
    } else {
      // Buffer
      await fs.writeFile(imagePath, imageData);
    }

    return imagePath;
  }

  /**
   * Get image path for use in tasks
   */
  getImagePath(workspacePath: string, filename: string): string {
    return path.join(workspacePath, this.assetsDir, filename);
  }

  /**
   * Build prompt for image generation
   */
  private buildImagePrompt(request: ImageGenerationRequest): string {
    const sections: string[] = [];

    sections.push('## Image Generation Request');
    sections.push('');
    sections.push(`**Prompt:** ${request.prompt}`);
    sections.push('');

    if (request.referenceImage) {
      sections.push(`**Reference Image:** ${request.referenceImage}`);
      sections.push('Use this image as a reference for style and composition.');
      sections.push('');
    }

    if (request.style) {
      sections.push(`**Style:** ${request.style}`);
      sections.push('');
    }

    if (request.size) {
      sections.push(`**Size:** ${request.size}`);
      sections.push('');
    }

    sections.push('## Instructions');
    sections.push('1. Generate the image according to the prompt');
    sections.push('2. Save the image to the assets/ folder');
    sections.push('3. Use a descriptive filename (e.g., task-description-timestamp.png)');
    sections.push('4. Return the path to the generated image');
    sections.push('');
    sections.push('**Note:** You have access to image generation capabilities. Use them to create the requested image.');

    return sections.join('\n');
  }

  /**
   * Extract image path from agent response
   */
  private extractImagePath(response: string, assetsPath: string): string | null {
    // Look for file paths in the response
    const pathPatterns = [
      /assets\/[^\s"']+\.(png|jpg|jpeg|gif|webp)/gi,
      /assets\/[^\s"']+\.(png|jpg|jpeg|gif|webp)/gi,
      /\/assets\/[^\s"']+\.(png|jpg|jpeg|gif|webp)/gi,
      new RegExp(`${assetsPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^\\s"']+\\.(png|jpg|jpeg|gif|webp)`, 'gi'),
    ];

    for (const pattern of pathPatterns) {
      const match = response.match(pattern);
      if (match && match[0]) {
        let imagePath = match[0];
        // Normalize path
        if (!path.isAbsolute(imagePath)) {
          imagePath = path.join(assetsPath, path.basename(imagePath));
        }
        return imagePath;
      }
    }

    // Also check for markdown image syntax
    const markdownPattern = /!\[.*?\]\(([^\s)]+\.(png|jpg|jpeg|gif|webp))\)/gi;
    const markdownMatch = response.match(markdownPattern);
    if (markdownMatch) {
      const imageMatch = markdownMatch[0].match(/\(([^)]+)\)/);
      if (imageMatch && imageMatch[1]) {
        let imagePath = imageMatch[1];
        if (!path.isAbsolute(imagePath)) {
          imagePath = path.join(assetsPath, path.basename(imagePath));
        }
        return imagePath;
      }
    }

    return null;
  }
}

export const imageGenerationService = new ImageGenerationService();
