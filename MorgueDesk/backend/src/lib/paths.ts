import path from "node:path";
import { fileURLToPath } from "node:url";

export const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const uploadRoot = path.resolve(backendRoot, process.env.UPLOAD_DIR ?? "./uploads/private");
