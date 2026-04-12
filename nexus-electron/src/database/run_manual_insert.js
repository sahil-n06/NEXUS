// Run manual data insertion script
// Execute the SQL script to insert sample data

const DatabaseConnection = require('./connection');
const path = require('path');
const fs = require('fs');

try {
  console.log('📦 Initializing database connection...');
  const db = DatabaseConnection.getConnection();
  
  console.log('📄 Reading manual data insertion script...');
  const sqlScript = fs.readFileSync(
    path.join(__dirname, 'manual_user_data_insert.sql'), 
    'utf8'
  );
  
  console.log('🚀 Executing manual data insertion...');
  
  // Split by semicolon and execute each statement
  const statements = sqlScript
    .split(';')
    .map(stmt => stmt.trim())
    .filter(stmt => stmt.length > 0 && !stmt.startsWith('--'));
  
  let successCount = 0;
  let errorCount = 0;
  
  for (const statement of statements) {
    try {
      if (statement.toLowerCase().includes('select')) {
        // For SELECT statements, just log the result
        const result = db.prepare(statement).all();
        console.log('✅', result);
      } else {
        // For INSERT/UPDATE/DELETE statements
        const result = db.prepare(statement).run();
        console.log(`✅ Statement executed: ${result.changes} rows affected`);
      }
      successCount++;
    } catch (error) {
      console.error(`❌ Error executing statement: ${statement}`);
      console.error(`   Error: ${error.message}`);
      errorCount++;
    }
  }
  
  console.log(`\n📊 Summary:`);
  console.log(`   ✅ Successful statements: ${successCount}`);
  console.log(`   ❌ Failed statements: ${errorCount}`);
  console.log(`\n🎉 Manual data insertion completed!`);
  
  // Verify data insertion
  console.log('\n🔍 Verifying inserted data:');
  
  const conversations = db.prepare('SELECT COUNT(*) as count FROM conversations').get();
  console.log(`   📝 Conversations: ${conversations.count}`);
  
  const messages = db.prepare('SELECT COUNT(*) as count FROM messages').get();
  console.log(`   💬 Messages: ${messages.count}`);
  
  const prompts = db.prepare('SELECT COUNT(*) as count FROM saved_prompts').get();
  console.log(`   💡 Saved Prompts: ${prompts.count}`);
  
} catch (error) {
  console.error('❌ Manual data insertion failed:', error.message);
  process.exit(1);
}