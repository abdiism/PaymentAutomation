import express from 'express';
import { query, validationResult } from 'express-validator';
import { cleanupDatabase } from '../services/transactionStorage.js';
import USSDService from '../services/ussdService.js';

const router = express.Router();

// Validation middleware
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: errors.array()
    });
  }
  next();
};

// Service health check
router.get('/health', (req, res) => {
  try {
    const health = {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      version: '1.0.0',
      environment: process.env.NODE_ENV || 'development',
      services: {
        ussd: 'operational',
        firebase: 'operational',
        storage: 'operational'
      }
    };

    res.status(200).json({
      success: true,
      health
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
      status: 'unhealthy'
    });
  }
});

// Get all supported services
router.get('/supported', (req, res) => {
  try {
    const services = USSDService.getSupportedServices();
    
    res.status(200).json({
      success: true,
      count: services.length,
      services
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Get service capabilities
router.get('/capabilities', (req, res) => {
  try {
    const capabilities = {
      actions: ['send_money', 'check_balance'],
      services: USSDService.getSupportedServices(),
      dialingMethods: USSDService.getSupportedDialingMethods(),
      features: [
        'Session management',
        'Transaction state tracking',
        'USSD code generation',
        'Phone number validation',
        'Transaction history',
        'QR code generation',
        'Multi-service support'
      ],
      limits: {
        maxSessionAge: '2 hours',
        maxTransactionHistory: 1000,
        maxPendingTransactions: 100,
        rateLimiting: '100 requests per 15 minutes'
      }
    };

    res.status(200).json({
      success: true,
      capabilities
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Get system statistics
router.get('/stats', (req, res) => {
  try {
    const statistics = USSDService.getStatistics();
    
    const systemStats = {
      ...statistics,
      system: {
        nodeVersion: process.version,
        platform: process.platform,
        arch: process.arch,
        uptime: process.uptime(),
        memory: process.memoryUsage(),
        pid: process.pid
      }
    };

    res.status(200).json({
      success: true,
      statistics: systemStats
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Cleanup expired data
router.post('/cleanup', [
  query('maxAge').optional().isInt({ min: 1, max: 1440 }).withMessage('Max age must be between 1 and 1440 minutes')
], handleValidationErrors, async (req, res) => {
  try {
    const maxAge = parseInt(req.query.maxAge) || 60; // Default 1 hour
    
    // Cleanup in-memory sessions and transactions
    USSDService.cleanup(maxAge);
    
    // Cleanup database (if enabled)
    let dbCleanup = null;
    if (process.env.ENABLE_DATABASE_CLEANUP === 'true') {
      dbCleanup = await cleanupDatabase();
    }

    const result = {
      success: true,
      message: 'Cleanup completed',
      maxAge,
      inMemoryCleanup: true,
      databaseCleanup: dbCleanup,
      timestamp: new Date().toISOString()
    };

    res.status(200).json(result);
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Get API documentation
router.get('/docs', (req, res) => {
  try {
    const documentation = {
      title: 'USSD Automation Backend API',
      version: '1.0.0',
      description: 'RESTful API for USSD automation with mobile money services',
      baseUrl: req.protocol + '://' + req.get('host') + '/api',
      endpoints: {
        ussd: {
          prefix: '/ussd',
          description: 'USSD transaction management',
          endpoints: [
            'POST /session - Create new session',
            'POST /send-money/start - Start send money flow',
            'POST /balance/check - Check balance',
            'POST /recipient/manual - Set recipient manually',
            'POST /recipient/contact - Set recipient from contact',
            'POST /recipient/qr - Set recipient from QR',
            'POST /amount - Set transaction amount',
            'POST /execute - Execute transaction',
            'POST /confirm - Confirm transaction result',
            'GET /state/:sessionId - Get transaction state',
            'POST /reset - Reset transaction',
            'GET /services - Get supported services',
            'GET /services/:serviceId - Get service details',
            'POST /validate/phone - Validate phone number',
            'GET /dialing/:dialingId - Get dialing status',
            'POST /qr-code - Generate QR code',
            'GET /methods - Get dialing methods',
            'GET /pending - Get pending transactions',
            'GET /stats - Get service statistics'
          ]
        },
        transactions: {
          prefix: '/transactions',
          description: 'Transaction history management',
          endpoints: [
            'POST / - Save new transaction',
            'GET /:transactionId - Get transaction by ID',
            'PUT /:transactionId - Update transaction',
            'DELETE /:transactionId - Delete transaction',
            'GET / - Get transaction history',
            'DELETE /user/:userId - Clear user history',
            'GET /stats/summary - Get statistics',
            'GET /recent/24h - Get recent transactions',
            'GET /failed/recent - Get failed transactions',
            'GET /service/:serviceId - Get transactions by service',
            'PUT /batch/update - Batch update transactions'
          ]
        },
        services: {
          prefix: '/services',
          description: 'Service management and monitoring',
          endpoints: [
            'GET /health - Service health check',
            'GET /supported - Get supported services',
            'GET /capabilities - Get service capabilities',
            'GET /stats - Get system statistics',
            'POST /cleanup - Cleanup expired data',
            'GET /docs - Get API documentation'
          ]
        }
      },
      authentication: 'None (for demo purposes)',
      rateLimit: '100 requests per 15 minutes per IP',
      supportedServices: USSDService.getSupportedServices().map(s => s.id)
    };

    res.status(200).json({
      success: true,
      documentation
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Get configuration info (non-sensitive)
router.get('/config', (req, res) => {
  try {
    const config = {
      environment: process.env.NODE_ENV || 'development',
      port: process.env.PORT || 3001,
      corsOrigin: process.env.FRONTEND_URL || 'http://localhost:5173',
      rateLimiting: {
        windowMs: 15 * 60 * 1000, // 15 minutes
        max: 100 // requests per window
      },
      firebase: {
        projectId: process.env.FIREBASE_PROJECT_ID || 'not-configured',
        databaseUrl: process.env.FIREBASE_DATABASE_URL || 'not-configured'
      },
      features: {
        databaseCleanup: process.env.ENABLE_DATABASE_CLEANUP === 'true',
        transactionCleanup: process.env.ENABLE_TRANSACTION_CLEANUP === 'true'
      },
      limits: {
        bodyLimit: '10mb',
        maxHistoryItems: 1000,
        sessionTimeout: '2 hours'
      }
    };

    res.status(200).json({
      success: true,
      config
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Test endpoint for development
router.get('/test', (req, res) => {
  try {
    const testData = {
      message: 'USSD Automation Backend API is working!',
      timestamp: new Date().toISOString(),
      requestHeaders: req.headers,
      environment: process.env.NODE_ENV || 'development',
      supportedServices: USSDService.getSupportedServices().length,
      uptime: process.uptime()
    };

    res.status(200).json({
      success: true,
      test: testData
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

export default router;