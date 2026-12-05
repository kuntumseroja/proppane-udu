/** @type {import('next').NextConfig} */
const nextConfig = {
  // Workspace packages ship TypeScript source with ".js" import specifiers.
  transpilePackages: ["@proppane/core", "@proppane/host", "@proppane/source-whatsapp"],
  serverExternalPackages: ["pg"],
  webpack(config) {
    config.resolve.extensionAlias = {
      ".js": [".ts", ".tsx", ".js"],
    };
    return config;
  },
};
export default nextConfig;
