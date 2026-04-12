# Resources Folder

## Required Icons for Building

### For Windows Build:
- **icon.ico** - Windows icon file (256x256 or 512x512 pixels)
  - You can create this using online tools or Photoshop
  - Recommended: Use https://www.icoconverter.com/ to convert PNG to ICO

### For macOS Build:
- **icon.icns** - macOS icon file (512x512 pixels minimum)
  - Use Icon Composer or online tools to create

### For Linux Build:
- **icon.png** - Linux icon file (512x512 pixels)

## How to Create Icons:

1. **Create a square logo/icon** (512x512 pixels recommended)
2. **Save as PNG** first
3. **Convert to appropriate format:**
   - Windows: Use https://www.icoconverter.com/ (PNG → ICO)
   - macOS: Use https://cloudconvert.com/png-to-icns (PNG → ICNS)
   - Linux: Keep as PNG

4. **Place files here:**
   - icon.ico (for Windows)
   - icon.icns (for macOS)
   - icon.png (for Linux)

## Temporary Solution:
If you don't have icons ready right now, you can:
1. Use the default Electron icon (build will still work)
2. Add proper icons before final distribution

**Note:** The build process will continue even without custom icons, but you should add them before distributing to users.
