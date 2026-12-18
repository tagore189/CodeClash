import { randomUUID } from "node:crypto";
import { mkdir, open, unlink } from "node:fs/promises";
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import { logSafeError } from "./safeErrors.js";
import { getConfig } from "../config.js";
import { createImageStorage } from "../services/imageStorage.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const IMAGE_TYPES = new Map([
  ["image/jpeg", { extension: ".jpg", signature: (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff }],
  ["image/png", { extension: ".png", signature: (bytes) => bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) }],
  ["image/gif", { extension: ".gif", signature: (bytes) => ["GIF87a", "GIF89a"].includes(bytes.subarray(0, 6).toString("ascii")) }],
  ["image/webp", { extension: ".webp", signature: (bytes) => bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP" }],
]);
const MAX_IMAGE_DIMENSION = 10000;
const MAX_IMAGE_PIXELS = 25000000;

function readImageDimensions(type, bytes) {
  if (type === "image/png" && bytes.length >= 24) return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  if (type === "image/gif" && bytes.length >= 10) return { width: bytes.readUInt16LE(6), height: bytes.readUInt16LE(8) };
  if (type === "image/webp" && bytes.length >= 30 && bytes.toString("ascii", 12, 16) === "VP8X") {
    return { width: 1 + bytes.readUIntLE(24, 3), height: 1 + bytes.readUIntLE(27, 3) };
  }
  if (type === "image/webp" && bytes.length >= 30 && bytes.toString("ascii", 12, 16) === "VP8 "
      && bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) {
    return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff };
  }
  if (type === "image/webp" && bytes.length >= 25 && bytes.toString("ascii", 12, 16) === "VP8L" && bytes[20] === 0x2f) {
    return {
      width: 1 + bytes[21] + ((bytes[22] & 0x3f) << 8),
      height: 1 + ((bytes[22] & 0xc0) >> 6) + (bytes[23] << 2) + ((bytes[24] & 0x0f) << 10),
    };
  }
  if (type === "image/jpeg") {
    let offset = 2;
    while (offset + 4 < bytes.length) {
      if (bytes[offset] !== 0xff) { offset += 1; continue; }
      const marker = bytes[offset + 1];
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
        return { height: bytes.readUInt16BE(offset + 5), width: bytes.readUInt16BE(offset + 7) };
      }
      if (marker === 0xda || marker === 0xd9) break;
      const segmentLength = bytes.readUInt16BE(offset + 2);
      if (segmentLength < 2) break;
      offset += segmentLength + 2;
    }
  }
  return null;
}

function validImageDimensions(dimensions) {
  return Boolean(dimensions && Number.isInteger(dimensions.width) && Number.isInteger(dimensions.height)
    && dimensions.width > 0 && dimensions.height > 0
    && dimensions.width <= MAX_IMAGE_DIMENSION && dimensions.height <= MAX_IMAGE_DIMENSION
    && dimensions.width * dimensions.height <= MAX_IMAGE_PIXELS);
}

// Configure storage
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const destination = path.join(__dirname, '../../uploads/images');
    mkdir(destination, { recursive: true }).then(
      () => cb(null, destination),
      (error) => cb(error),
    );
  },
  filename: (req, file, cb) => {
    const imageType = IMAGE_TYPES.get(file.mimetype);
    cb(null, `${file.fieldname}-${randomUUID()}${imageType?.extension || ".invalid"}`);
  }
});

// File filter for images only
const fileFilter = (req, file, cb) => {
  if (IMAGE_TYPES.has(file.mimetype)) {
    cb(null, true);
  } else {
    const error = new Error("Unsupported image type");
    error.status = 415;
    cb(error, false);
  }
};

// Configure multer
const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024,
    fields: 8,
    parts: 10,
    fieldNameSize: 100,
    fieldSize: 1024 * 1024,
  }
});

export async function removeUploadedFile(file, req) {
  if (!file?.path) return;
  try {
    await unlink(file.path);
  } catch (error) {
    if (error?.code !== "ENOENT") logSafeError(req, error, "uploaded_file_cleanup_failed");
  }
}

export async function removeStoredUpload(file, req) {
  if (file?.asset?.provider === "cloudinary") {
    try {
      await createImageStorage(getConfig()).deleteAsset(file.asset.publicId);
    } catch (error) {
      logSafeError(req, error, "uploaded_cloud_image_cleanup_failed");
    }
  }
  await removeUploadedFile(file, req);
}

export function uploadImage(fieldName) {
  return [
    upload.single(fieldName),
    async (req, res, next) => {
      if (!req.file) return next();
      const imageType = IMAGE_TYPES.get(req.file.mimetype);
      let handle;
      let isSupportedImage = false;
      try {
        handle = await open(req.file.path, "r");
        const bytes = Buffer.alloc(Math.min(req.file.size, 65536));
        const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0);
        isSupportedImage = imageType?.signature(bytes.subarray(0, bytesRead)) === true;
        isSupportedImage = isSupportedImage && validImageDimensions(readImageDimensions(req.file.mimetype, bytes.subarray(0, bytesRead)));
        const openedHandle = handle;
        handle = null;
        await openedHandle.close();
      } catch (error) {
        await handle?.close();
        await removeUploadedFile(req.file, req);
        return next(error);
      }
      if (!isSupportedImage) {
        await removeUploadedFile(req.file, req);
        return res.status(400).json({
          success: false,
          message: "Uploaded file is not a supported image.",
          requestId: res.locals?.requestId,
        });
      }
      try {
        const config = getConfig();
        if (config.imageStorage.provider === "cloudinary") {
          req.file.asset = await createImageStorage(config).uploadFile(
            req.file,
            fieldName === "profilePic" ? "codeclash/profiles" : "codeclash/challenges",
          );
          await removeUploadedFile(req.file, req);
        } else if (config.isProduction) {
          throw new Error("Production image storage cannot use the local filesystem");
        }
      } catch (error) {
        await removeStoredUpload(req.file, req);
        return next(error);
      }
      return next();
    },
  ];
}

export default upload;
