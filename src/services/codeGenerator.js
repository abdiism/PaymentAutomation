// USSD Code configurations for different mobile money services
export const USSD_CODES = {
  zaad: {
    send: '*681*{phone}*{amount}#',
    balance: '*682#',
    name: 'Zaad Service',
    currency: 'SOS',
    country: 'Somalia'
  },
  ebirr: {
    send: '*127*{phone}*{amount}#',
    balance: '*128#',
    name: 'E-Birr Service',
    currency: 'ETB',
    country: 'Ethiopia'
  },
  mpesa: {
    send: '*150*00*{phone}*{amount}#',
    balance: '*150*00#',
    name: 'M-Pesa Service',
    currency: 'KES',
    country: 'Kenya'
  },
  mtn: {
    send: '*165*{phone}*{amount}#',
    balance: '*165#',
    name: 'MTN Mobile Money',
    currency: 'UGX',
    country: 'Uganda'
  }
};

export const PHONE_FORMATS = {
  zaad: {
    countryCode: '+252',
    format: /^(\+252|0)?[67]\d{8}$/,
    normalize: (phone) => phone.replace(/^(\+252|0)/, ''),
    example: '0612345678'
  },
  ebirr: {
    countryCode: '+251',
    format: /^(\+251|0)?9\d{8}$/,
    normalize: (phone) => phone.replace(/^(\+251|0)/, ''),
    example: '0912345678'
  },
  mpesa: {
    countryCode: '+254',
    format: /^(\+254|0)?7\d{8}$/,
    normalize: (phone) => phone.replace(/^(\+254|0)/, ''),
    example: '0712345678'
  },
  mtn: {
    countryCode: '+256',
    format: /^(\+256|0)?7\d{8}$/,
    normalize: (phone) => phone.replace(/^(\+256|0)/, ''),
    example: '0712345678'
  }
};

class USSDCodeGenerator {
  /**
   * Generate USSD code for sending money
   * @param {string} service - The mobile money service (zaad, ebirr, etc.)
   * @param {string} phone - The recipient phone number
   * @param {string|number} amount - The amount to send
   * @returns {string} The generated USSD code
   */
  static generateSendCode(service, phone, amount) {
    // Validate service exists
    if (!USSD_CODES[service]) {
      throw new Error(`Unsupported service: ${service}. Supported services: ${Object.keys(USSD_CODES).join(', ')}`);
    }

    // Validate amount
    const numericAmount = parseFloat(amount);
    if (isNaN(numericAmount) || numericAmount <= 0) {
      throw new Error('Invalid amount. Amount must be a positive number.');
    }

    // Format phone number
    const formattedPhone = this.formatPhoneForService(phone, service);
    
    // Generate code
    const template = USSD_CODES[service].send;
    const ussdCode = template
      .replace('{phone}', formattedPhone)
      .replace('{amount}', amount);

    return ussdCode;
  }

  /**
   * Generate USSD code for checking balance
   * @param {string} service - The mobile money service
   * @returns {string} The balance check USSD code
   */
  static generateBalanceCode(service) {
    if (!USSD_CODES[service]) {
      throw new Error(`Unsupported service: ${service}. Supported services: ${Object.keys(USSD_CODES).join(', ')}`);
    }
    return USSD_CODES[service].balance;
  }

  /**
   * Format and validate phone number for specific service
   * @param {string} phone - The phone number to format
   * @param {string} service - The mobile money service
   * @returns {string} The formatted phone number
   */
  static formatPhoneForService(phone, service) {
    const phoneConfig = PHONE_FORMATS[service];
    if (!phoneConfig) {
      console.warn(`No phone format configuration for service: ${service}. Using phone as-is.`);
      return phone;
    }

    // Remove all non-digit characters except +
    const cleanPhone = phone.replace(/[^\d+]/g, '');

    // Validate format
    if (!phoneConfig.format.test(cleanPhone)) {
      throw new Error(
        `Invalid phone format for ${service}. Expected format like: ${phoneConfig.example}. Got: ${phone}`
      );
    }

    // Normalize phone number (remove country code and leading zeros)
    return phoneConfig.normalize(cleanPhone);
  }

  /**
   * Get list of all supported services
   * @returns {Array} Array of service objects with id and details
   */
  static getSupportedServices() {
    return Object.keys(USSD_CODES).map(key => ({
      id: key,
      name: USSD_CODES[key].name,
      currency: USSD_CODES[key].currency,
      country: USSD_CODES[key].country,
      example: PHONE_FORMATS[key]?.example || 'N/A'
    }));
  }

  /**
   * Get service details by service ID
   * @param {string} serviceId - The service identifier
   * @returns {Object} Service details object
   */
  static getServiceDetails(serviceId) {
    if (!USSD_CODES[serviceId]) {
      throw new Error(`Service not found: ${serviceId}`);
    }

    return {
      id: serviceId,
      name: USSD_CODES[serviceId].name,
      currency: USSD_CODES[serviceId].currency,
      country: USSD_CODES[serviceId].country,
      phoneFormat: PHONE_FORMATS[serviceId]?.example || 'N/A',
      codes: {
        send: USSD_CODES[serviceId].send,
        balance: USSD_CODES[serviceId].balance
      }
    };
  }

  /**
   * Validate phone number for a specific service
   * @param {string} phone - The phone number to validate
   * @param {string} service - The service to validate against
   * @returns {Object} Validation result with isValid and message
   */
  static validatePhoneNumber(phone, service) {
    try {
      this.formatPhoneForService(phone, service);
      return {
        isValid: true,
        message: 'Phone number is valid',
        formatted: this.formatPhoneForService(phone, service)
      };
    } catch (error) {
      return {
        isValid: false,
        message: error.message,
        formatted: null
      };
    }
  }

  /**
   * Generate a complete transaction object with USSD code
   * @param {Object} transactionData - Transaction details
   * @returns {Object} Complete transaction object with USSD code
   */
  static generateTransaction(transactionData) {
    const { service, action, phone, amount } = transactionData;

    let ussdCode;
    if (action === 'send_money') {
      ussdCode = this.generateSendCode(service, phone, amount);
    } else if (action === 'check_balance') {
      ussdCode = this.generateBalanceCode(service);
    } else {
      throw new Error(`Unsupported action: ${action}`);
    }

    return {
      id: `tx_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      ussdCode,
      service,
      action,
      phone: action === 'send_money' ? this.formatPhoneForService(phone, service) : null,
      amount: action === 'send_money' ? amount : null,
      serviceDetails: this.getServiceDetails(service),
      createdAt: new Date().toISOString()
    };
  }

  /**
   * Parse USSD code to extract transaction details (reverse engineering)
   * @param {string} ussdCode - The USSD code to parse
   * @returns {Object} Parsed transaction details
   */
  static parseUSSDCode(ussdCode) {
    // Remove # from the end
    const code = ussdCode.replace(/#$/, '');
    
    // Try to match against known patterns
    for (const [serviceId, serviceConfig] of Object.entries(USSD_CODES)) {
      // Check balance codes
      if (code === serviceConfig.balance.replace(/#$/, '')) {
        return {
          service: serviceId,
          action: 'check_balance',
          serviceName: serviceConfig.name
        };
      }

      // Check send money codes
      const sendPattern = serviceConfig.send
        .replace('{phone}', '([\\d]+)')
        .replace('{amount}', '([\\d.]+)')
        .replace('#', '');
      
      const sendRegex = new RegExp(`^${sendPattern}$`);
      const sendMatch = code.match(sendRegex);
      
      if (sendMatch) {
        return {
          service: serviceId,
          action: 'send_money',
          phone: sendMatch[1],
          amount: sendMatch[2],
          serviceName: serviceConfig.name
        };
      }
    }

    throw new Error(`Unable to parse USSD code: ${ussdCode}`);
  }
}

export default USSDCodeGenerator;