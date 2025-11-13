import { Buffer } from 'buffer';

globalThis.process = {
  env: {
    NODE_ENV: import.meta.env.MODE,
  },
} as unknown as NodeJS.Process;

globalThis.Buffer = Buffer;

// Intercept fetch to redirect proof server requests through our proxy when running locally
const originalFetch = window.fetch;
window.fetch = function (input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  
  // Check if we're running on localhost
  const isLocalhost = window.location.hostname === 'localhost' || 
                      window.location.hostname === '127.0.0.1' || 
                      window.location.hostname === '0.0.0.0';
  
  // If on localhost and the request is going to a proof server endpoint
  if (isLocalhost && url.includes('/prove-tx')) {
    // Extract the proof server domain from the URL
    const urlObj = new URL(url);
    
    // If it's going to an external proof server or directly to /prove-tx
    if (urlObj.hostname !== window.location.hostname || !url.includes('/api/proof-server')) {
      const newUrl = `${window.location.origin}/api/proof-server/prove-tx`;
      console.log(`🔀 Redirecting proof server request: ${url} → ${newUrl}`);
      
      // Make the request with the new URL
      if (typeof input === 'string') {
        return originalFetch.call(this, newUrl, init);
      } else if (input instanceof URL) {
        return originalFetch.call(this, newUrl, init);
      } else {
        return originalFetch.call(this, new Request(newUrl, input), init);
      }
    }
  }
  
  // Otherwise, use the original fetch
  return originalFetch.call(this, input, init);
};
