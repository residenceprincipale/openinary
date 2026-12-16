import sharp from 'sharp';
import './sharp-runtime';
import type { ImageFormat, ImageTransformParams, OptimizationResult, TransformDefaults } from '../../types';
import { SHARP_INPUT_OPTIONS } from './sharp-options';
import { parseBackgroundColor } from './background';

export class Compression {
  constructor(private defaults?: TransformDefaults | (() => TransformDefaults)) {}

  /** Host-app defaults; a getter keeps the config page live. */
  private configured(): TransformDefaults {
    return typeof this.defaults === "function" ? this.defaults() : (this.defaults ?? {});
  }

  /** Formats applyFormat() can actually encode. Excludes "auto". */
  private static readonly ENCODABLE_FORMATS = new Set<string>([
    'avif', 'webp', 'jpeg', 'jpg', 'png', 'gif'
  ]);

  /**
   * Encodes an image in the format its params name. The service settles the
   * format before this runs; a video format asked of an image (f_mp4 on a
   * .jpg) is encoded like a legacy client's image: PNG for a PNG, else JPEG.
   */
  async optimizeForDelivery(
    inputPath: string,
    params: ImageTransformParams,
    /**
     * For a chained render, whose input is a lossless PNG intermediate: its
     * byte size says nothing about the image, and its own params may set no
     * size although an earlier group did. `sized` is whether any group set
     * one, `sizeHint` the size the large-file heuristics go by instead.
     */
    options: { sized?: boolean; sizeHint?: number } = {},
  ): Promise<OptimizationResult> {
    const originalBuffer = await sharp(inputPath, SHARP_INPUT_OPTIONS).toBuffer();
    const originalSize = originalBuffer.length;
    const heuristicSize = options.sizeHint ?? originalSize;
    const metadata = await sharp(inputPath, SHARP_INPUT_OPTIONS).metadata();

    const requested = params.format && Compression.ENCODABLE_FORMATS.has(params.format)
      ? params.format
      : metadata.format === 'png' ? 'png' : 'jpeg';
    const format = requested === 'jpg' ? 'jpeg' : requested;
    const userQuality = params.quality ? parseInt(String(params.quality)) : undefined;
    const quality = this.calculateOptimalQuality(heuristicSize, format, userQuality);

    // A size the URL asked for was already applied; only an unsized delivery is capped.
    const sized = options.sized ?? Boolean(params.width || params.height);
    let pipeline = this.preparePipeline(inputPath, metadata, sized ? 0 : heuristicSize);
    pipeline = this.applyFormat(pipeline, format, quality, params.background);

    const optimizedBuffer = await pipeline.toBuffer();
    const optimizedSize = optimizedBuffer.length;
    return {
      buffer: optimizedBuffer,
      format,
      originalSize,
      optimizedSize,
      savings: ((originalSize - optimizedSize) / originalSize) * 100,
      compressionRatio: originalSize / optimizedSize,
    };
  }

  private preparePipeline(
    inputPath: string,
    metadata: sharp.Metadata,
    originalSize: number
  ): sharp.Sharp {
    let pipeline = sharp(inputPath, SHARP_INPUT_OPTIONS);
    
    // Resolution reduction only for extremely large files
    if (originalSize > 5 * 1024 * 1024) { // > 5MB
      const maxDimension = metadata.channels! >= 3 ? 1920 : 1600;
      if (metadata.width! > maxDimension || metadata.height! > maxDimension) {
        pipeline = pipeline.resize(maxDimension, maxDimension, {
          fit: 'inside',
          withoutEnlargement: true
        });
      }
    }
    
    // Keeps the metadata (orientation, ICC profile).
    pipeline = pipeline.withMetadata();
    
    return pipeline;
  }
  
  private applyFormat(
    pipeline: sharp.Sharp,
    format: ImageFormat,
    quality: number,
    background?: string
  ): sharp.Sharp {
    switch (format) {
      case 'avif':
        return pipeline.avif({
          quality,
          effort: 1, 
          chromaSubsampling: '4:2:0'
        });
        
      case 'webp':
        return pipeline.webp({
          quality,
          effort: 1, 
          smartSubsample: false
        });
        
      case 'jpeg':
      case 'jpg':
        // JPEG has no alpha: without flatten() transparent pixels turn black.
        return pipeline
          .flatten({
            background: parseBackgroundColor(background === 'transparent' ? undefined : background),
          })
          .jpeg({
            quality,
            progressive: false,
            mozjpeg: false,
            chromaSubsampling: '4:2:0'
          });
        
      case 'png':
        return pipeline.png({
          compressionLevel: 3,
          adaptiveFiltering: false
        });

      case 'gif':
        return pipeline.gif();

      default:
        // PNG fallback
        return pipeline.png({
          compressionLevel: 3,
          adaptiveFiltering: false
        });
    }
  }

  /**
   * Calculates optimal quality based on content (simplified for speed).
   * If userQuality is provided, it takes precedence over automatic calculation.
   */
  private calculateOptimalQuality(
    fileSize: number,
    format: string,
    userQuality?: number
  ): number {
    if (userQuality !== undefined && !isNaN(userQuality) && userQuality >= 1 && userQuality <= 100) {
      return userQuality;
    }

    const configuredQuality = this.configured().image?.quality;
    let baseQuality = configuredQuality ?? 85;

    // Simplified format-specific adjustments, unless the host app set one
    // quality for every format.
    switch (format) {
      case 'avif':
        baseQuality = configuredQuality ?? 80;
        break;
      case 'webp':
        baseQuality = configuredQuality ?? 85;
        break;
      case 'jpeg':
        baseQuality = configuredQuality ?? 90;
        break;
      case 'png':
        return 100; // PNG is lossless, no quality adjustment needed
    }
    
    // Simplified size-based adjustment (less aggressive)
    if (fileSize > 5 * 1024 * 1024) baseQuality -= 5; // Only for very large files
    
    // Limits (higher minimum quality)
    return Math.max(70, Math.min(95, baseQuality));
  }
}
