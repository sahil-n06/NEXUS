/**
 * Simple test runner for integration tests
 */

import { exec } from 'child_process';
import path from 'path';

const testFile = path.join(__dirname, 'integration.test.ts');

console.log('🔧 Running Integration Test Suite...\n');

// Compile and run the test
exec(`npx tsx ${testFile}`, (error, stdout, stderr) => {
  if (error) {
    console.error('❌ Test execution error:', error);
    return;
  }
  
  if (stderr) {
    console.error('⚠️  Test stderr:', stderr);
  }
  
  console.log(stdout);
});