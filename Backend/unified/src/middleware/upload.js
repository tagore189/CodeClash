import { randomUUID } from "node:crypto";
import { mkdir, open, unlink } from "node:fs/promises";
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import { logSafeError } from "./safeErrors.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const IMAGE_TYPES = new Map([
  ["image/jpeg", { extension: ".jpg", signature: (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff }],
  ["image/png", { extension: ".png", signature: (bytes) => bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) }],
  ["image/gif", { extension: ".gif", signature: (bytes) => ["GIF87a", "GIF89a"].includes(bytes.subarray(0, 6).toString("ascii")) }],
  ["image/webp", { extension: ".webp", signature: (bytes) => bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP" }],
]);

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
        const bytes = Buffer.alloc(12);
        const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0);
        isSupportedImage = imageType?.signature(bytes.subarray(0, bytesRead)) === true;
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
      return next();
    },
  ];
}

export default upload;
