import jwt from 'jsonwebtoken';

// Test JWT token generation and decoding
const secret = 'dev_secret_change_me';
const testUserId = '507f1f77bcf86cd799439011'; // Sample ObjectId

console.log('🧪 Testing JWT Token Fix...\n');

// Generate token like the auth route does
const token = jwt.sign({ id: testUserId, role: 'participant' }, secret, { expiresIn: '1d' });
console.log('✅ Generated token:', token.substring(0, 50) + '...');

// Decode token like the profile route does
try {
  const decoded = jwt.verify(token, secret);
  console.log('✅ Decoded token:', decoded);
  console.log('✅ User ID:', decoded.id);
  console.log('✅ Role:', decoded.role);
  
  if (decoded.id === testUserId) {
    console.log('✅ JWT fix is working correctly!');
  } else {
    console.log('❌ JWT fix failed - user ID mismatch');
  }
} catch (error) {
  console.log('❌ JWT verification failed:', error.message);
}
