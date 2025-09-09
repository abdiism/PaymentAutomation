import USSDController from './ussdController.js';
import USSDDialer from './ussdDialer.js';
import USSDCodeGenerator from './codeGenerator.js';
import { v4 as uuidv4 } from 'uuid';

class USSDService {
  constructor() {
    this.controller = USSDController;
    this.dialer = USSDDialer;
    this.codeGenerator = USSDCodeGenerator;
  }

  /**
   * Create a new session for USSD operations
   * @param {string} userId - Optional user ID
   * @returns {Object} Session information
   */
  createSession(userId = null) {
    const sessionId = this.controller.generateSessionId();
    return {
      sessionId,
      userId,
      created: new Date().toISOString(),
      status: 'active'
    };
  }

  /**
   * Start send money flow
   * @param {string} sessionId - The session ID
   * @param {string} userService - The mobile money service (zaad, ebirr, etc.)
   * @param {string} userId - Optional user ID
   * @returns {Object} Transaction state
   */
  async startSendMoney(sessionId, userService, userId = null) {
    try {
      // Validate service
      if (!this.isServiceSupported(userService)) {
        throw new Error(`Unsupported service: ${userService}`);
      }

      const state = this.controller.startTransaction(sessionId, 'send_money', userService, userId);
      
      return {
        success: true,
        sessionId,
        transactionId: state.id,
        currentStep: state.currentStep,
        service: state.service,
        nextAction: 'set_recipient',
        timestamp: state.updatedAt
      };
    } catch (error) {
      throw new Error(`Failed to start send money flow: ${error.message}`);
    }
  }

  /**
   * Start balance check flow
   * @param {string} sessionId - The session ID
   * @param {string} userService - The mobile money service
   * @param {string} userId - Optional user ID
   * @returns {Object} Balance check result
   */
  async startBalanceCheck(sessionId, userService, userId = null) {
    try {
      // Validate service
      if (!this.isServiceSupported(userService)) {
        throw new Error(`Unsupported service: ${userService}`);
      }

      const state = this.controller.startTransaction(sessionId, 'check_balance', userService, userId);
      
      // For balance check, we can proceed directly to execution
      const confirmed = this.controller.confirmTransaction(sessionId);
      const result = await this.executeTransaction(sessionId);

      return {
        success: true,
        sessionId,
        transactionId: state.id,
        action: 'check_balance',
        service: userService,
        dialingResult: result,
        timestamp: new Date().toISOString()
      };
    } catch (error) {
      throw new Error(`Failed to check balance: ${error.message}`);
    }
  }

  /**
   * Set recipient from manual input
   * @param {string} sessionId - The session ID
   * @param {string} phone - The recipient phone number
   * @param {string} name - Optional recipient name
   * @returns {Object} Updated transaction state
   */
  async setRecipientManual(sessionId, phone, name = '') {
    try {
      const state = this.controller.setRecipient(sessionId, phone, name, 'manual');
      
      return {
        success: true,
        sessionId,
        transactionId: state.id,
        currentStep: state.currentStep,
        recipient: state.recipient,
        nextAction: 'set_amount',
        timestamp: state.updatedAt
      };
    } catch (error) {
      throw new Error(`Failed to set recipient: ${error.message}`);
    }
  }

  /**
   * Set recipient from contacts
   * @param {string} sessionId - The session ID
   * @param {Object} contactData - Contact information
   * @returns {Object} Updated transaction state
   */
  async setRecipientFromContact(sessionId, contactData) {
    try {
      const { phone, name } = contactData;
      const state = this.controller.setRecipient(sessionId, phone, name, 'contact');
      
      return {
        success: true,
        sessionId,
        transactionId: state.id,
        currentStep: state.currentStep,
        recipient: state.recipient,
        nextAction: 'set_amount',
        timestamp: state.updatedAt
      };
    } catch (error) {
      throw new Error(`Failed to set recipient from contact: ${error.message}`);
    }
  }

  /**
   * Set recipient from QR scan
   * @param {string} sessionId - The session ID
   * @param {string} phone - The phone number from QR code
   * @param {string} name - Optional name from QR code
   * @returns {Object} Updated transaction state
   */
  async setRecipientFromQR(sessionId, phone, name = '') {
    try {
      const state = this.controller.setRecipient(sessionId, phone, name, 'qr');
      
      return {
        success: true,
        sessionId,
        transactionId: state.id,
        currentStep: state.currentStep,
        recipient: state.recipient,
        nextAction: 'set_amount',
        timestamp: state.updatedAt
      };
    } catch (error) {
      throw new Error(`Failed to set recipient from QR: ${error.message}`);
    }
  }

  /**
   * Set transaction amount
   * @param {string} sessionId - The session ID
   * @param {string|number} amount - The amount to send
   * @returns {Object} Updated transaction state with USSD code
   */
  async setAmount(sessionId, amount) {
    try {
      // Validate amount
      const numericAmount = parseFloat(amount);
      if (!amount || numericAmount <= 0) {
        throw new Error('Invalid amount. Amount must be a positive number.');
      }

      const state = this.controller.setAmount(sessionId, amount);
      
      return {
        success: true,
        sessionId,
        transactionId: state.id,
        currentStep: state.currentStep,
        amount: state.amount,
        ussdCode: state.ussdCode,
        recipient: state.recipient,
        service: state.service,
        nextAction: 'confirm_transaction',
        timestamp: state.updatedAt
      };
    } catch (error) {
      throw new Error(`Failed to set amount: ${error.message}`);
    }
  }

  /**
   * Execute the complete transaction
   * @param {string} sessionId - The session ID
   * @returns {Object} Execution result
   */
  async executeTransaction(sessionId) {
    try {
      const state = this.controller.getSessionState(sessionId);
      
      // Confirm the transaction first
      const confirmed = this.controller.confirmTransaction(sessionId);
      
      // Execute USSD dialing
      const dialingResult = await this.dialer.dialUSSD(confirmed.ussdCode, {
        id: confirmed.id,
        action: confirmed.action,
        recipient: confirmed.recipient,
        amount: confirmed.amount,
        service: confirmed.service,
        sessionId: sessionId
      });

      // Mark transaction as completed (pending user confirmation)
      this.controller.completeTransaction(sessionId, dialingResult);
      
      return {
        success: true,
        sessionId,
        transactionId: confirmed.id,
        dialingId: dialingResult.dialingId,
        ussdCode: confirmed.ussdCode,
        instructions: dialingResult.instructions,
        alternatives: dialingResult.alternatives,
        status: 'pending_user_confirmation',
        timestamp: new Date().toISOString()
      };
    } catch (error) {
      // Mark transaction as failed
      this.controller.failTransaction(sessionId, error.message);
      throw new Error(`Failed to execute transaction: ${error.message}`);
    }
  }

  /**
   * Confirm transaction result from user
   * @param {string} sessionId - The session ID
   * @param {string} dialingId - The dialing ID
   * @param {Object} userResult - The result provided by user
   * @returns {Object} Confirmation result
   */
  async confirmTransactionResult(sessionId, dialingId, userResult) {
    try {
      const confirmation = await this.dialer.confirmTransactionResult(dialingId, userResult);
      
      // Update session state
      if (userResult.success) {
        this.controller.completeTransaction(sessionId, userResult);
      } else {
        this.controller.failTransaction(sessionId, userResult.error || 'Transaction failed');
      }

      return {
        success: true,
        sessionId,
        dialingId,
        status: userResult.success ? 'completed' : 'failed',
        result: userResult,
        timestamp: confirmation.timestamp
      };
    } catch (error) {
      throw new Error(`Failed to confirm transaction result: ${error.message}`);
    }
  }

  /**
   * Get current transaction state
   * @param {string} sessionId - The session ID
   * @returns {Object} Current session state
   */
  getTransactionState(sessionId) {
    try {
      const state = this.controller.getSessionState(sessionId);
      return {
        success: true,
        sessionId,
        state
      };
    } catch (error) {
      throw new Error(`Failed to get transaction state: ${error.message}`);
    }
  }

  /**
   * Reset transaction
   * @param {string} sessionId - The session ID
   * @returns {Object} Reset confirmation
   */
  resetTransaction(sessionId) {
    try {
      const state = this.controller.resetSession(sessionId);
      return {
        success: true,
        sessionId,
        message: 'Transaction reset successfully',
        state,
        timestamp: new Date().toISOString()
      };
    } catch (error) {
      throw new Error(`Failed to reset transaction: ${error.message}`);
    }
  }

  /**
   * Get supported services
   * @returns {Array} Array of supported mobile money services
   */
  getSupportedServices() {
    return this.codeGenerator.getSupportedServices();
  }

  /**
   * Get service details
   * @param {string} serviceId - The service ID
   * @returns {Object} Service details
   */
  getServiceDetails(serviceId) {
    return this.codeGenerator.getServiceDetails(serviceId);
  }

  /**
   * Validate phone number for a service
   * @param {string} phone - The phone number
   * @param {string} service - The service ID
   * @returns {Object} Validation result
   */
  validatePhoneNumber(phone, service) {
    return this.codeGenerator.validatePhoneNumber(phone, service);
  }

  /**
   * Check if service is supported
   * @param {string} serviceId - The service ID
   * @returns {boolean} Whether the service is supported
   */
  isServiceSupported(serviceId) {
    const supportedServices = this.getSupportedServices();
    return supportedServices.some(service => service.id === serviceId);
  }

  /**
   * Get dialing status
   * @param {string} dialingId - The dialing ID
   * @returns {Object} Dialing status
   */
  getDialingStatus(dialingId) {
    return this.dialer.getDialingStatus(dialingId);
  }

  /**
   * Get pending transactions for monitoring
   * @returns {Array} Array of pending transactions
   */
  getPendingTransactions() {
    return this.dialer.getPendingTransactions();
  }

  /**
   * Generate QR code for USSD
   * @param {string} ussdCode - The USSD code
   * @returns {Object} QR code data
   */
  generateQRCode(ussdCode) {
    return this.dialer.generateQRCode(ussdCode);
  }

  /**
   * Get supported dialing methods
   * @returns {Array} Array of supported methods
   */
  getSupportedDialingMethods() {
    return this.dialer.getSupportedMethods();
  }

  /**
   * Cleanup old sessions and transactions
   * @param {number} maxAgeMinutes - Maximum age in minutes
   */
  cleanup(maxAgeMinutes = 60) {
    this.controller.cleanupSessions(maxAgeMinutes);
    this.dialer.cleanupPendingTransactions(maxAgeMinutes);
  }

  /**
   * Get service statistics
   * @returns {Object} Service statistics
   */
  getStatistics() {
    return {
      supportedServices: this.getSupportedServices().length,
      activeSessions: this.controller.getActiveSessions().length,
      pendingTransactions: this.getPendingTransactions().length,
      supportedMethods: this.getSupportedDialingMethods().length,
      uptime: process.uptime(),
      timestamp: new Date().toISOString()
    };
  }
}

// Export singleton instance
export default new USSDService();