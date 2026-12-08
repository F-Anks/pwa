import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

const base = "/pwa/";

export default defineConfig({
  base,
  server: {
    host: true,
    port: 5173,
    strictPort: true,
    allowedHosts: true
  },
  preview: {
    host: true,
    port: 4173,
    strictPort: true,
    allowedHosts: true
  },
  plugins:[
    react(),
    VitePWA({
      registerType:"autoUpdate",
      devOptions: {
        enabled: true
      },
      includeAssets: ['favicon.svg', 'icons.svg', 'robots.txt'],
      workbox:{
        navigateFallback: `${base}index.html`,
        navigateFallbackDenylist: [/^\/pwa\/pwa-geolocalizacion(?:\/|$)/],
        globPatterns: ['**/*.{js,css,html,ico,png,svg,json}'],
        globIgnores: ['**/screenshots/**']
      },
      manifest:{
        name: 'React PWA',
        short_name: 'PWA',
        description: 'App vite + react with pwa',
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color:'#ffffff',
        theme_color:'#228be6',
        screenshots: [
          {
            src: `${base}screenshots/image1.jpg`,
            sizes: '728x410',
            type: 'image/webp',
            form_factor:'wide'
          },
          {
            src: `${base}screenshots/image2.jpg`,
            sizes: '736x1309',
            type: 'image/jpeg',
            form_factor:'narrow'
          }
        ],
        icons:[
          {
            src: `${base}icons/192.png`,
            sizes: "192x192",
            type:"image/png",
            purpose: "any"
          },
          {
            src: `${base}icons/192.png`,
            sizes: "192x192",
            type:"image/png",
            purpose: "maskable"
          },
          {
            src: `${base}icons/512.png`,
            sizes: "512x512",
            type:"image/png",
            purpose: "any"
          },
          {
            src: `${base}icons/512.png`,
            sizes: "512x512",
            type:"image/png",
            purpose: "maskable"
          }
        ] 
      }
    })
  ]
})