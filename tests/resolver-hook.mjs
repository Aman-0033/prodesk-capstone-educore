import fs from "node:fs";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

const extensions = [".ts", ".tsx", ".js", ".mjs", "/index.ts", "/index.js"];

export async function resolve(specifier, context, nextResolve) {
  if (specifier === "server-only") {
    return {
      url: "data:text/javascript,",
      shortCircuit: true,
    };
  }

  let target = specifier;

  // Resolve @/ alias to src/
  if (target.startsWith("@/")) {
    target = path.resolve(process.cwd(), "src", target.slice(2));
  } else if (target.startsWith("./") || target.startsWith("../")) {
    if (context.parentURL) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      target = path.resolve(parentDir, target);
    }
  }

  if (path.isAbsolute(target)) {
    // If exact file exists
    if (fs.existsSync(target) && fs.statSync(target).isFile()) {
      return nextResolve(pathToFileURL(target).href, context);
    }
    // Try extensions
    for (const ext of extensions) {
      const candidate = target + ext;
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return nextResolve(pathToFileURL(candidate).href, context);
      }
    }
  }

  return nextResolve(specifier, context);
}
