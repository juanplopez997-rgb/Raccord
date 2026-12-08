/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // The preview-image route reads these from disk; make sure they ship with the function.
  outputFileTracingIncludes: {
    "/api/og": [
      "./node_modules/@fontsource/figtree/files/figtree-latin-800-normal.woff",
      "./node_modules/@fontsource/source-serif-4/files/source-serif-4-latin-400-italic.woff",
      "./node_modules/@fontsource/source-serif-4/files/source-serif-4-latin-600-normal.woff",
      "./public/covers/*.jpg",
    ],
  },
};

export default nextConfig;
