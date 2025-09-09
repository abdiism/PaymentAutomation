// USSD Flow States
export const FLOW_STATES = {
  IDLE: 'idle',
  SELECTING_RECIPIENT: 'selecting_recipient',
  ENTERING_AMOUNT: 'entering_amount',
  CONFIRMING: 'confirming',
  DIALING: 'dialing',
  COMPLETED: 'completed',
  FAILED: 'failed'
};

// Transaction Data Structure
const getInitialState = () => ({
  id: null,
  action: '',
  recipient: {
    phone: '',
    name: '',
    source: '' // manual, contact, qr
  },
  amount: '',
  service: '',
  ussdCode: '',
  currentStep: FLOW_STATES.IDLE,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  userId: null,
  sessionId: null
});

class USSDController {
  constructor() {
    this.sessions = new Map(); // In-memory session storage
  }

  // Generate unique session ID
  generateSessionId() {
    return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  // Get or create session
  getSession(sessionId) {
    if (!this.sessions.has(sessionId)) {
      const newSession = {
        ...getInitialState(),
        sessionId
      };
      this.sessions.set(sessionId, newSession);
    }
    return this.sessions.get(sessionId);
  }

  // Step 1: User selects action (Send Money)
  startTransaction(sessionId, action, userService, userId = null) {
    const session = this.getSession(sessionId);
    
    Object.assign(session, {
      ...getInitialState(),
      id: `tx_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      action: action,
      service: userService,
      currentStep: FLOW_STATES.SELECTING_RECIPIENT,
      sessionId,
      userId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    this.sessions.set(sessionId, session);
    return this.getSessionState(sessionId);
  }

  // Step 2: User provides recipient (manual/contact/qr)
  setRecipient(sessionId, phone, name = '', source = 'manual') {
    const session = this.getSession(sessionId);
    
    if (session.currentStep !== FLOW_STATES.SELECTING_RECIPIENT) {
      throw new Error(`Invalid state transition. Current step: ${session.currentStep}`);
    }

    session.recipient = {
      phone: this.formatPhoneNumber(phone, session.service),
      name: name,
      source: source
    };
    session.currentStep = FLOW_STATES.ENTERING_AMOUNT;
    session.updatedAt = new Date().toISOString();

    this.sessions.set(sessionId, session);
    return this.getSessionState(sessionId);
  }

  // Step 3: User enters amount
  setAmount(sessionId, amount) {
    const session = this.getSession(sessionId);
    
    if (session.currentStep !== FLOW_STATES.ENTERING_AMOUNT) {
      throw new Error(`Invalid state transition. Current step: ${session.currentStep}`);
    }

    // Validate amount
    const numericAmount = parseFloat(amount);
    if (isNaN(numericAmount) || numericAmount <= 0) {
      throw new Error('Invalid amount. Amount must be a positive number.');
    }

    session.amount = amount;
    session.currentStep = FLOW_STATES.CONFIRMING;
    session.updatedAt = new Date().toISOString();
    
    // Generate USSD code
    session.ussdCode = this.generateUSSDCode(session);

    this.sessions.set(sessionId, session);
    return this.getSessionState(sessionId);
  }

  // Step 4: Confirm and prepare for execution
  confirmTransaction(sessionId) {
    const session = this.getSession(sessionId);
    
    if (session.currentStep !== FLOW_STATES.CONFIRMING) {
      throw new Error(`Invalid state transition. Current step: ${session.currentStep}`);
    }

    if (!this.validateTransaction(session)) {
      throw new Error('Invalid transaction data');
    }

    session.currentStep = FLOW_STATES.DIALING;
    session.updatedAt = new Date().toISOString();

    this.sessions.set(sessionId, session);
    return this.getSessionState(sessionId);
  }

  // Mark transaction as completed
  completeTransaction(sessionId, result = {}) {
    const session = this.getSession(sessionId);
    
    session.currentStep = FLOW_STATES.COMPLETED;
    session.result = result;
    session.completedAt = new Date().toISOString();
    session.updatedAt = new Date().toISOString();

    this.sessions.set(sessionId, session);
    return this.getSessionState(sessionId);
  }

  // Mark transaction as failed
  failTransaction(sessionId, error) {
    const session = this.getSession(sessionId);
    
    session.currentStep = FLOW_STATES.FAILED;
    session.error = error;
    session.failedAt = new Date().toISOString();
    session.updatedAt = new Date().toISOString();

    this.sessions.set(sessionId, session);
    return this.getSessionState(sessionId);
  }

  // Generate USSD code based on service and data
  generateUSSDCode(session) {
    const { service, recipient, amount, action } = session;
    
    if (action === 'send_money') {
      return this.generateSendCode(service, recipient.phone, amount);
    } else if (action === 'check_balance') {
      return this.generateBalanceCode(service);
    }
    
    throw new Error(`Unsupported action: ${action}`);
  }

  // Generate send money USSD code
  generateSendCode(service, phone, amount) {
    const codes = {
      zaad: `*681*${phone}*${amount}#`,
      ebirr: `*127*${phone}*${amount}#`
    };

    if (!codes[service]) {
      throw new Error(`Unsupported service: ${service}`);
    }

    return codes[service];
  }

  // Generate balance check USSD code
  generateBalanceCode(service) {
    const codes = {
      zaad: '*682#',
      ebirr: '*128#'
    };

    if (!codes[service]) {
      throw new Error(`Unsupported service: ${service}`);
    }

    return codes[service];
  }

  // Format phone number for specific service
  formatPhoneNumber(phone, service) {
    const phoneFormats = {
      zaad: {
        countryCode: '+252',
        format: /^(\+252|0)?[67]\d{8}$/,
        normalize: (phone) => phone.replace(/^(\+252|0)/, '')
      },
      ebirr: {
        countryCode: '+251',
        format: /^(\+251|0)?9\d{8}$/,
        normalize: (phone) => phone.replace(/^(\+251|0)/, '')
      }
    };

    const phoneConfig = phoneFormats[service];
    if (!phoneConfig) {
      return phone; // Return as-is if no format config
    }

    // Validate format
    if (!phoneConfig.format.test(phone)) {
      throw new Error(`Invalid phone format for ${service}. Phone: ${phone}`);
    }

    // Normalize phone number
    return phoneConfig.normalize(phone);
  }

  // Validate transaction data
  validateTransaction(session) {
    const { action, recipient, amount, service } = session;
    
    if (!action || !service) {
      return false;
    }

    if (action === 'send_money') {
      return recipient.phone && amount && parseFloat(amount) > 0;
    }
    
    if (action === 'check_balance') {
      return true;
    }

    return false;
  }

  // Get current session state
  getSessionState(sessionId) {
    const session = this.getSession(sessionId);
    return { ...session };
  }

  // Reset session
  resetSession(sessionId) {
    const initialState = {
      ...getInitialState(),
      sessionId
    };
    this.sessions.set(sessionId, initialState);
    return this.getSessionState(sessionId);
  }

  // Clean up old sessions (call periodically)
  cleanupSessions(maxAgeMinutes = 60) {
    const cutoffTime = new Date(Date.now() - maxAgeMinutes * 60 * 1000);
    
    for (const [sessionId, session] of this.sessions.entries()) {
      const sessionTime = new Date(session.updatedAt);
      if (sessionTime < cutoffTime) {
        this.sessions.delete(sessionId);
      }
    }
  }

  // Get all active sessions (for debugging/monitoring)
  getActiveSessions() {
    return Array.from(this.sessions.values());
  }
}

// Export singleton instance
export default new USSDController();