/** How Chrome is started to draw boards: by browser.ts, or in the Docker image by start.sh as a user of its own. */
export const ARGS = [
  // No way out but through `answer`: a proxy nobody listens on, for this machine's own addresses too.
  "--proxy-server=socks5://127.0.0.1:9",
  "--proxy-bypass-list=<-loopback>",
  "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
  "--disable-background-networking",
  "--disable-component-update",
  "--disable-sync",
  // A container's /dev/shm is small.
  "--disable-dev-shm-usage",
  // Drawn as the app draws (see its browser.ts for why each).
  "--font-render-hinting=none",
  "--force-color-profile=srgb",
  "--hide-scrollbars",
  "--no-first-run",
  "--no-default-browser-check",
  "--window-size=4096,4096",
  "--disable-backgrounding-occluded-windows",
  "--disable-renderer-backgrounding",
  "--disable-background-timer-throttling",
  "--force-gpu-mem-available-mb=1024",
  "--enable-unsafe-swiftshader",
];
