import { v4 as uuidv4 } from 'uuid';
import { saveTransaction, getTransactionHistory } from './transactionStorage.js';
import USSDCodeGenerator from './codeGenerator.js';

class USSDDialer {
  constructor() {
    this.pendingTransactions = new Map();
    this.dialingHistory = new Map();
  }

  /**
   * Execute USSD dialing (Web-adapted version)
   * Since this is a web environment, we simulate the dialing process
   * and provide the USSD code for manual execution or integration
   * @param {string} ussdCode - The USSD code to dial
   * @param {Object} transactionData - Transaction metadata
   * @returns {Object} Dialing result with instructions
   */
  async dialUSSD(ussdCode, transactionData = null) {
    try {
      const dialingId = uuidv4();
      const timestamp = new Date().toISOString();

      // Validate USSD code format
      if (!this.validateUSSDCode(ussdCode)) {
        throw new Error('Invalid USSD code format');
      }

      // Create dialing record
      const dialingRecord = {
        id: dialingId,
        ussdCode,
        transactionData,
        timestamp,
        status: 'pending',
        method: 'web_simulation',
        userAgent: 'web-browser',
        platform: 'web'
      };

      // Store pending transaction
      this.pendingTransactions.set(dialingId, dialingRecord);

      // Save transaction to persistent storage if provided
      if (transactionData) {
        await this.saveTransactionHistory(ussdCode, transactionData, dialingId);
      }

      // Since this is a web environment, we provide multiple options for execution
      const result = await this.executeWebDialing(ussdCode, dialingRecord);

      // Update status
      dialingRecord.status = 'initiated';
      dialingRecord.result = result;
      this.pendingTransactions.set(dialingId, dialingRecord);

      return {
        success: true,
        dialingId,
        ussdCode,
        method: 'web_browser',
        instructions: result.instructions,
        alternatives: result.alternatives,
        timestamp,
        transactionId: transactionData?.id || null
      };

    } catch (error) {
      console.error('USSD Dial Error:', error);
      throw new Error(`Failed to execute USSD: ${error.message}`);
    }
  }

  /**
   * Web-adapted USSD execution with multiple options
   * @param {string} ussdCode - The USSD code
   * @param {Object} dialingRecord - The dialing record
   * @returns {Object} Execution result with multiple options
   */
  async executeWebDialing(ussdCode, dialingRecord) {
    // Parse USSD code to provide context
    let parsedCode = null;
    try {
      parsedCode = USSDCodeGenerator.parseUSSDCode(ussdCode);
    } catch (error) {
      // Ignore parsing errors
    }

    return {
      success: true,
      instructions: {
        primary: `Dial ${ussdCode} on your mobile device`,
        steps: [
          'Open your phone\'s dialer',
          `Type: ${ussdCode}`,
          'Press the call/dial button',
          'Follow the prompts on your mobile device',
          'Return here to confirm the transaction'
        ]
      },
      alternatives: [
        {
          method: 'mobile_browser',
          description: 'Use mobile browser with tel: link',
          action: `tel:${encodeURIComponent(ussdCode)}`,
          supported: 'iOS and some Android browsers'
        },
        {
          method: 'sms_method',
          description: 'Alternative SMS-based transaction (if supported)',
          note: 'Some services provide SMS alternatives to USSD'
        },
        {
          method: 'app_integration',
          description: 'Use official mobile money app',
          note: 'Most mobile money services have official apps'
        }
      ],
      contextInfo: parsedCode ? {
        service: parsedCode.serviceName,
        action: parsedCode.action,
        details: parsedCode.action === 'send_money' ? 
          `Sending ${parsedCode.amount} to ${parsedCode.phone}` : 
          'Checking account balance'
      } : null,
      dialingRecord: dialingRecord.id
    };
  }

  /**
   * Validate USSD code format
   * @param {string} ussdCode - The USSD code to validate
   * @returns {boolean} Whether the code is valid
   */
  validateUSSDCode(ussdCode) {
    // Basic USSD format validation: starts with *, contains digits and *, ends with #
    const ussdPattern = /^\*[\d*]+#$/;
    return ussdPattern.test(ussdCode);
  }

  /**
   * Quick balance check for a service
   * @param {string} service - The mobile money service
   * @returns {Object} Balance check result
   */
  async checkBalance(service) {
    try {
      const balanceCode = USSDCodeGenerator.generateBalanceCode(service);
      const transactionData = {
        action: 'check_balance',
        service: service,
        timestamp: new Date().toISOString()
      };

      return await this.dialUSSD(balanceCode, transactionData);
    } catch (error) {
      throw new Error(`Balance check failed: ${error.message}`);
    }
  }

  /**
   * Confirm transaction completion (called by user after manual execution)
   * @param {string} dialingId - The dialing record ID
   * @param {Object} result - The transaction result from user
   * @returns {Object} Confirmation result
   */
  async confirmTransactionResult(dialingId, result) {
    const dialingRecord = this.pendingTransactions.get(dialingId);
    
    if (!dialingRecord) {
      throw new Error('Dialing record not found or expired');
    }

    // Update record with user-provided result
    dialingRecord.status = result.success ? 'completed' : 'failed';
    dialingRecord.userResult = result;
    dialingRecord.completedAt = new Date().toISOString();

    // Move to history
    this.dialingHistory.set(dialingId, dialingRecord);
    this.pendingTransactions.delete(dialingId);

    // Update transaction in storage if exists
    if (dialingRecord.transactionData) {
      await this.updateTransactionResult(dialingRecord.transactionData.id, result);
    }

    return {
      success: true,
      dialingId,
      status: dialingRecord.status,
      result: result,
      timestamp: dialingRecord.completedAt
    };
  }

  /**
   * Get dialing status
   * @param {string} dialingId - The dialing record ID
   * @returns {Object} Status information
   */
  getDialingStatus(dialingId) {
    let record = this.pendingTransactions.get(dialingId);
    if (!record) {
      record = this.dialingHistory.get(dialingId);
    }

    if (!record) {
      throw new Error('Dialing record not found');
    }

    return {
      id: record.id,
      status: record.status,
      ussdCode: record.ussdCode,
      timestamp: record.timestamp,
      completedAt: record.completedAt || null,
      result: record.result || null,
      userResult: record.userResult || null
    };
  }

  /**
   * Get all pending transactions
   * @returns {Array} Array of pending transactions
   */
  getPendingTransactions() {
    return Array.from(this.pendingTransactions.values());
  }

  /**
   * Save transaction to persistent storage
   * @param {string} ussdCode - The USSD code
   * @param {Object} transactionData - Transaction details
   * @param {string} dialingId - The dialing record ID
   */
  async saveTransactionHistory(ussdCode, transactionData, dialingId) {
    const historyItem = {
      id: transactionData.id || `tx_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      dialingId,
      ussdCode,
      action: transactionData.action,
      recipient: transactionData.recipient || null,
      amount: transactionData.amount || null,
      service: transactionData.service,
      timestamp: new Date().toISOString(),
      platform: 'web',
      status: 'pending'
    };

    await saveTransaction(historyItem);
    return historyItem;
  }

  /**
   * Update transaction result in storage
   * @param {string} transactionId - The transaction ID
   * @param {Object} result - The transaction result
   */
  async updateTransactionResult(transactionId, result) {
    // This would typically update the transaction in Firebase
    // For now, we'll store it in memory
    console.log(`Updating transaction ${transactionId} with result:`, result);
  }

  /**
   * Clean up old pending transactions
   * @param {number} maxAgeMinutes - Maximum age in minutes
   */
  cleanupPendingTransactions(maxAgeMinutes = 30) {
    const cutoffTime = new Date(Date.now() - maxAgeMinutes * 60 * 1000);
    
    for (const [dialingId, record] of this.pendingTransactions.entries()) {
      const recordTime = new Date(record.timestamp);
      if (recordTime < cutoffTime) {
        // Move to history as expired
        record.status = 'expired';
        record.expiredAt = new Date().toISOString();
        this.dialingHistory.set(dialingId, record);
        this.pendingTransactions.delete(dialingId);
      }
    }
  }

  /**
   * Generate QR code data for USSD (for mobile scanning)
   * @param {string} ussdCode - The USSD code
   * @returns {Object} QR code data
   */
  generateQRCode(ussdCode) {
    return {
      type: 'ussd',
      code: ussdCode,
      action: 'dial',
      timestamp: new Date().toISOString(),
      // QR code libraries can use this data to generate scannable codes
      qrData: `tel:${ussdCode}`,
      displayText: `Scan to dial: ${ussdCode}`
    };
  }

  /**
   * Get supported dialing methods for current environment
   * @returns {Array} Array of supported methods
   */
  getSupportedMethods() {
    return [
      {
        id: 'manual_dial',
        name: 'Manual Dialing',
        description: 'Copy USSD code and dial manually on your phone',
        availability: 'Always available',
        recommended: true
      },
      {
        id: 'tel_link',
        name: 'Tel: Link (Mobile Browsers)',
        description: 'Click to open phone dialer with pre-filled USSD code',
        availability: 'Mobile browsers (iOS, some Android)',
        recommended: false
      },
      {
        id: 'qr_code',
        name: 'QR Code Scanning',
        description: 'Generate QR code for mobile scanning',
        availability: 'Devices with QR code readers',
        recommended: false
      }
    ];
  }
}

// Export singleton instance
export default new USSDDialer();