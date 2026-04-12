/**
 * DOM Polyfills for Electron Main Process
 * 
 * This file provides polyfills for browser APIs that might be required by
 * document processing libraries (pdf-parse, mammoth, xlsx) in the main process.
 */

// Polyfill for DOMMatrix
if (typeof (global as any).DOMMatrix === 'undefined') {
  class DOMMatrix {
    constructor(
      public a: number = 1,
      public b: number = 0,
      public c: number = 0,
      public d: number = 1,
      public e: number = 0,
      public f: number = 0
    ) {}

    // Add basic methods that might be required
    translate(x: number, y: number): DOMMatrix {
      return new DOMMatrix(this.a, this.b, this.c, this.d, this.e + x, this.f + y);
    }

    scale(scaleX: number, scaleY?: number): DOMMatrix {
      scaleY = scaleY ?? scaleX;
      return new DOMMatrix(
        this.a * scaleX,
        this.b * scaleX,
        this.c * scaleY,
        this.d * scaleY,
        this.e,
        this.f
      );
    }
  }

  (global as any).DOMMatrix = DOMMatrix;
}

// Polyfill for basic window object
if (typeof (global as any).window === 'undefined') {
  (global as any).window = {
    addEventListener: () => {},
    removeEventListener: () => {},
    location: { href: 'electron://main' },
    navigator: {
      userAgent: 'Electron'
    }
  };
}

// Polyfill for basic document object
if (typeof (global as any).document === 'undefined') {
  (global as any).document = {
    createElement: () => ({}),
    addEventListener: () => {},
    removeEventListener: () => {},
    body: {},
    head: {}
  };
}

// Polyfill for console if needed
if (typeof (global as any).console === 'undefined') {
  (global as any).console = console;
}

// Export a function to initialize polyfills
export function initializeDOMPolyfills() {
  console.log('✅ DOM polyfills initialized for Electron main process');
}

// Also export as default for compatibility
export default initializeDOMPolyfills;