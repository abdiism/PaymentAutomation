import express from 'express';
import { body, param, validationResult } from 'express-validator';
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

// Create new session
router.post('/session', (req, res) => {
  try {
    const { userId } = req.body;
    const session = USSDService.createSession(userId);
    
    res.status(201).json({
      success: true,
      session
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Start send money flow
router.post('/send-money/start', [
  body('sessionId').notEmpty().withMessage('Session ID is required'),
  body('service').isIn(['zaad', 'ebirr', 'mpesa', 'mtn']).withMessage('Invalid service'),
  body('userId').optional().isString()
], handleValidationErrors, async (req, res) => {
  try {
    const { sessionId, service, userId } = req.body;
    
    const result = await USSDService.startSendMoney(sessionId, service, userId);
    
    res.status(200).json(result);
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

// Start balance check
router.post('/balance/check', [
  body('sessionId').notEmpty().withMessage('Session ID is required'),
  body('service').isIn(['zaad', 'ebirr', 'mpesa', 'mtn']).withMessage('Invalid service'),
  body('userId').optional().isString()
], handleValidationErrors, async (req, res) => {
  try {
    const { sessionId, service, userId } = req.body;
    
    const result = await USSDService.startBalanceCheck(sessionId, service, userId);
    
    res.status(200).json(result);
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

// Set recipient manually
router.post('/recipient/manual', [
  body('sessionId').notEmpty().withMessage('Session ID is required'),
  body('phone').isMobilePhone().withMessage('Invalid phone number'),
  body('name').optional().isString().trim()
], handleValidationErrors, async (req, res) => {
  try {
    const { sessionId, phone, name } = req.body;
    
    const result = await USSDService.setRecipientManual(sessionId, phone, name);
    
    res.status(200).json(result);
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

// Set recipient from contact
router.post('/recipient/contact', [
  body('sessionId').notEmpty().withMessage('Session ID is required'),
  body('contact.phone').isMobilePhone().withMessage('Invalid phone number'),
  body('contact.name').optional().isString().trim()
], handleValidationErrors, async (req, res) => {
  try {
    const { sessionId, contact } = req.body;
    
    const result = await USSDService.setRecipientFromContact(sessionId, contact);
    
    res.status(200).json(result);
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

// Set recipient from QR code
router.post('/recipient/qr', [
  body('sessionId').notEmpty().withMessage('Session ID is required'),
  body('phone').isMobilePhone().withMessage('Invalid phone number'),
  body('name').optional().isString().trim()
], handleValidationErrors, async (req, res) => {
  try {
    const { sessionId, phone, name } = req.body;
    
    const result = await USSDService.setRecipientFromQR(sessionId, phone, name);
    
    res.status(200).json(result);
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

// Set amount
router.post('/amount', [
  body('sessionId').notEmpty().withMessage('Session ID is required'),
  body('amount').isFloat({ min: 0.01 }).withMessage('Amount must be a positive number')
], handleValidationErrors, async (req, res) => {
  try {
    const { sessionId, amount } = req.body;
    
    const result = await USSDService.setAmount(sessionId, amount);
    
    res.status(200).json(result);
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

// Execute transaction
router.post('/execute', [
  body('sessionId').notEmpty().withMessage('Session ID is required')
], handleValidationErrors, async (req, res) => {
  try {
    const { sessionId } = req.body;
    
    const result = await USSDService.executeTransaction(sessionId);
    
    res.status(200).json(result);
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

// Confirm transaction result
router.post('/confirm', [
  body('sessionId').notEmpty().withMessage('Session ID is required'),
  body('dialingId').notEmpty().withMessage('Dialing ID is required'),
  body('result.success').isBoolean().withMessage('Result success must be boolean'),
  body('result.message').optional().isString(),
  body('result.error').optional().isString()
], handleValidationErrors, async (req, res) => {
  try {
    const { sessionId, dialingId, result } = req.body;
    
    const confirmation = await USSDService.confirmTransactionResult(sessionId, dialingId, result);
    
    res.status(200).json(confirmation);
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

// Get transaction state
router.get('/state/:sessionId', [
  param('sessionId').notEmpty().withMessage('Session ID is required')
], handleValidationErrors, (req, res) => {
  try {
    const { sessionId } = req.params;
    
    const state = USSDService.getTransactionState(sessionId);
    
    res.status(200).json(state);
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

// Reset transaction
router.post('/reset', [
  body('sessionId').notEmpty().withMessage('Session ID is required')
], handleValidationErrors, (req, res) => {
  try {
    const { sessionId } = req.body;
    
    const result = USSDService.resetTransaction(sessionId);
    
    res.status(200).json(result);
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

// Get supported services
router.get('/services', (req, res) => {
  try {
    const services = USSDService.getSupportedServices();
    
    res.status(200).json({
      success: true,
      services
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Get service details
router.get('/services/:serviceId', [
  param('serviceId').notEmpty().withMessage('Service ID is required')
], handleValidationErrors, (req, res) => {
  try {
    const { serviceId } = req.params;
    
    const serviceDetails = USSDService.getServiceDetails(serviceId);
    
    res.status(200).json({
      success: true,
      service: serviceDetails
    });
  } catch (error) {
    res.status(404).json({
      success: false,
      error: error.message
    });
  }
});

// Validate phone number
router.post('/validate/phone', [
  body('phone').notEmpty().withMessage('Phone number is required'),
  body('service').isIn(['zaad', 'ebirr', 'mpesa', 'mtn']).withMessage('Invalid service')
], handleValidationErrors, (req, res) => {
  try {
    const { phone, service } = req.body;
    
    const validation = USSDService.validatePhoneNumber(phone, service);
    
    res.status(200).json({
      success: true,
      validation
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

// Get dialing status
router.get('/dialing/:dialingId', [
  param('dialingId').notEmpty().withMessage('Dialing ID is required')
], handleValidationErrors, (req, res) => {
  try {
    const { dialingId } = req.params;
    
    const status = USSDService.getDialingStatus(dialingId);
    
    res.status(200).json({
      success: true,
      status
    });
  } catch (error) {
    res.status(404).json({
      success: false,
      error: error.message
    });
  }
});

// Generate QR code for USSD
router.post('/qr-code', [
  body('ussdCode').matches(/^\*[\d*]+#$/).withMessage('Invalid USSD code format')
], handleValidationErrors, (req, res) => {
  try {
    const { ussdCode } = req.body;
    
    const qrData = USSDService.generateQRCode(ussdCode);
    
    res.status(200).json({
      success: true,
      qrData
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

// Get supported dialing methods
router.get('/methods', (req, res) => {
  try {
    const methods = USSDService.getSupportedDialingMethods();
    
    res.status(200).json({
      success: true,
      methods
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Get pending transactions (for monitoring)
router.get('/pending', (req, res) => {
  try {
    const pendingTransactions = USSDService.getPendingTransactions();
    
    res.status(200).json({
      success: true,
      count: pendingTransactions.length,
      transactions: pendingTransactions
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Get service statistics
router.get('/stats', (req, res) => {
  try {
    const statistics = USSDService.getStatistics();
    
    res.status(200).json({
      success: true,
      statistics
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

export default router;