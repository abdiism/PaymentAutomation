import { getFirestore } from '../config/firebase.js';
import { v4 as uuidv4 } from 'uuid';

const COLLECTION_TRANSACTIONS = 'transactions';
const COLLECTION_USERS = 'users';
const COLLECTION_SESSIONS = 'sessions';
const MAX_HISTORY_ITEMS = 1000;

/**
 * Save transaction to Firebase Firestore
 * @param {Object} transaction - Transaction data
 * @returns {Promise<Object>} Saved transaction with ID
 */
export const saveTransaction = async (transaction) => {
  try {
    const db = getFirestore();
    const transactionsRef = db.collection(COLLECTION_TRANSACTIONS);
    
    // Ensure transaction has an ID
    if (!transaction.id) {
      transaction.id = uuidv4();
    }

    // Add metadata
    const transactionData = {
      ...transaction,
      createdAt: transaction.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      version: 1
    };

    // Save to Firestore
    await transactionsRef.doc(transaction.id).set(transactionData);
    
    console.log(`✅ Transaction saved: ${transaction.id}`);
    return transactionData;
  } catch (error) {
    console.error('❌ Save transaction error:', error);
    throw new Error(`Failed to save transaction: ${error.message}`);
  }
};

/**
 * Update existing transaction
 * @param {string} transactionId - Transaction ID
 * @param {Object} updates - Updates to apply
 * @returns {Promise<Object>} Updated transaction
 */
export const updateTransaction = async (transactionId, updates) => {
  try {
    const db = getFirestore();
    const transactionRef = db.collection(COLLECTION_TRANSACTIONS).doc(transactionId);
    
    // Get current transaction
    const doc = await transactionRef.get();
    if (!doc.exists) {
      throw new Error('Transaction not found');
    }

    const currentData = doc.data();
    
    // Prepare update data
    const updateData = {
      ...updates,
      updatedAt: new Date().toISOString(),
      version: (currentData.version || 1) + 1
    };

    // Update in Firestore
    await transactionRef.update(updateData);
    
    // Return updated transaction
    const updatedDoc = await transactionRef.get();
    const updatedData = updatedDoc.data();
    
    console.log(`✅ Transaction updated: ${transactionId}`);
    return updatedData;
  } catch (error) {
    console.error('❌ Update transaction error:', error);
    throw new Error(`Failed to update transaction: ${error.message}`);
  }
};

/**
 * Get transaction by ID
 * @param {string} transactionId - Transaction ID
 * @returns {Promise<Object|null>} Transaction data or null if not found
 */
export const getTransaction = async (transactionId) => {
  try {
    const db = getFirestore();
    const transactionRef = db.collection(COLLECTION_TRANSACTIONS).doc(transactionId);
    
    const doc = await transactionRef.get();
    if (!doc.exists) {
      return null;
    }

    return {
      id: doc.id,
      ...doc.data()
    };
  } catch (error) {
    console.error('❌ Get transaction error:', error);
    throw new Error(`Failed to get transaction: ${error.message}`);
  }
};

/**
 * Get transaction history for a user
 * @param {string} userId - User ID (optional)
 * @param {Object} filters - Filter options
 * @returns {Promise<Array>} Array of transactions
 */
export const getTransactionHistory = async (userId = null, filters = {}) => {
  try {
    const db = getFirestore();
    let query = db.collection(COLLECTION_TRANSACTIONS);

    // Apply user filter
    if (userId) {
      query = query.where('userId', '==', userId);
    }

    // Apply service filter
    if (filters.service) {
      query = query.where('service', '==', filters.service);
    }

    // Apply action filter
    if (filters.action) {
      query = query.where('action', '==', filters.action);
    }

    // Apply status filter
    if (filters.status) {
      query = query.where('status', '==', filters.status);
    }

    // Apply date range filter
    if (filters.startDate) {
      query = query.where('createdAt', '>=', filters.startDate);
    }
    if (filters.endDate) {
      query = query.where('createdAt', '<=', filters.endDate);
    }

    // Apply ordering and limit
    query = query.orderBy('createdAt', 'desc');
    
    const limit = filters.limit || 50;
    if (limit > 0) {
      query = query.limit(Math.min(limit, MAX_HISTORY_ITEMS));
    }

    // Execute query
    const snapshot = await query.get();
    
    const transactions = [];
    snapshot.forEach(doc => {
      transactions.push({
        id: doc.id,
        ...doc.data()
      });
    });

    console.log(`✅ Retrieved ${transactions.length} transactions`);
    return transactions;
  } catch (error) {
    console.error('❌ Get transaction history error:', error);
    throw new Error(`Failed to get transaction history: ${error.message}`);
  }
};

/**
 * Delete transaction
 * @param {string} transactionId - Transaction ID
 * @returns {Promise<boolean>} Success status
 */
export const deleteTransaction = async (transactionId) => {
  try {
    const db = getFirestore();
    const transactionRef = db.collection(COLLECTION_TRANSACTIONS).doc(transactionId);
    
    // Check if transaction exists
    const doc = await transactionRef.get();
    if (!doc.exists) {
      throw new Error('Transaction not found');
    }

    // Delete transaction
    await transactionRef.delete();
    
    console.log(`✅ Transaction deleted: ${transactionId}`);
    return true;
  } catch (error) {
    console.error('❌ Delete transaction error:', error);
    throw new Error(`Failed to delete transaction: ${error.message}`);
  }
};

/**
 * Clear all transaction history for a user
 * @param {string} userId - User ID
 * @returns {Promise<number>} Number of deleted transactions
 */
export const clearTransactionHistory = async (userId) => {
  try {
    const db = getFirestore();
    const query = db.collection(COLLECTION_TRANSACTIONS)
      .where('userId', '==', userId);

    const snapshot = await query.get();
    
    if (snapshot.empty) {
      return 0;
    }

    // Delete in batches
    const batch = db.batch();
    snapshot.docs.forEach(doc => {
      batch.delete(doc.ref);
    });

    await batch.commit();
    
    const deletedCount = snapshot.size;
    console.log(`✅ Cleared ${deletedCount} transactions for user: ${userId}`);
    return deletedCount;
  } catch (error) {
    console.error('❌ Clear transaction history error:', error);
    throw new Error(`Failed to clear transaction history: ${error.message}`);
  }
};

/**
 * Get transaction statistics
 * @param {string} userId - User ID (optional)
 * @param {Object} filters - Filter options
 * @returns {Promise<Object>} Transaction statistics
 */
export const getTransactionStatistics = async (userId = null, filters = {}) => {
  try {
    const db = getFirestore();
    let query = db.collection(COLLECTION_TRANSACTIONS);

    // Apply user filter
    if (userId) {
      query = query.where('userId', '==', userId);
    }

    // Apply date range filter
    if (filters.startDate) {
      query = query.where('createdAt', '>=', filters.startDate);
    }
    if (filters.endDate) {
      query = query.where('createdAt', '<=', filters.endDate);
    }

    const snapshot = await query.get();
    
    const stats = {
      total: 0,
      completed: 0,
      failed: 0,
      pending: 0,
      byService: {},
      byAction: {},
      totalAmount: 0,
      averageAmount: 0,
      dateRange: {
        earliest: null,
        latest: null
      }
    };

    const amounts = [];
    
    snapshot.forEach(doc => {
      const data = doc.data();
      stats.total++;

      // Count by status
      if (data.status === 'completed') stats.completed++;
      else if (data.status === 'failed') stats.failed++;
      else stats.pending++;

      // Count by service
      if (data.service) {
        stats.byService[data.service] = (stats.byService[data.service] || 0) + 1;
      }

      // Count by action
      if (data.action) {
        stats.byAction[data.action] = (stats.byAction[data.action] || 0) + 1;
      }

      // Calculate amount statistics
      if (data.amount && data.action === 'send_money') {
        const amount = parseFloat(data.amount);
        if (!isNaN(amount)) {
          amounts.push(amount);
          stats.totalAmount += amount;
        }
      }

      // Track date range
      if (data.createdAt) {
        if (!stats.dateRange.earliest || data.createdAt < stats.dateRange.earliest) {
          stats.dateRange.earliest = data.createdAt;
        }
        if (!stats.dateRange.latest || data.createdAt > stats.dateRange.latest) {
          stats.dateRange.latest = data.createdAt;
        }
      }
    });

    // Calculate average amount
    if (amounts.length > 0) {
      stats.averageAmount = stats.totalAmount / amounts.length;
    }

    console.log(`✅ Generated statistics for ${stats.total} transactions`);
    return stats;
  } catch (error) {
    console.error('❌ Get transaction statistics error:', error);
    throw new Error(`Failed to get transaction statistics: ${error.message}`);
  }
};

/**
 * Save user session data
 * @param {string} sessionId - Session ID
 * @param {Object} sessionData - Session data
 * @returns {Promise<Object>} Saved session
 */
export const saveSession = async (sessionId, sessionData) => {
  try {
    const db = getFirestore();
    const sessionRef = db.collection(COLLECTION_SESSIONS).doc(sessionId);
    
    const data = {
      ...sessionData,
      sessionId,
      createdAt: sessionData.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString() // 2 hours
    };

    await sessionRef.set(data);
    
    console.log(`✅ Session saved: ${sessionId}`);
    return data;
  } catch (error) {
    console.error('❌ Save session error:', error);
    throw new Error(`Failed to save session: ${error.message}`);
  }
};

/**
 * Get session data
 * @param {string} sessionId - Session ID
 * @returns {Promise<Object|null>} Session data or null if not found/expired
 */
export const getSession = async (sessionId) => {
  try {
    const db = getFirestore();
    const sessionRef = db.collection(COLLECTION_SESSIONS).doc(sessionId);
    
    const doc = await sessionRef.get();
    if (!doc.exists) {
      return null;
    }

    const data = doc.data();
    
    // Check if session is expired
    if (data.expiresAt && new Date(data.expiresAt) < new Date()) {
      // Delete expired session
      await sessionRef.delete();
      return null;
    }

    return {
      id: doc.id,
      ...data
    };
  } catch (error) {
    console.error('❌ Get session error:', error);
    throw new Error(`Failed to get session: ${error.message}`);
  }
};

/**
 * Delete session
 * @param {string} sessionId - Session ID
 * @returns {Promise<boolean>} Success status
 */
export const deleteSession = async (sessionId) => {
  try {
    const db = getFirestore();
    const sessionRef = db.collection(COLLECTION_SESSIONS).doc(sessionId);
    
    await sessionRef.delete();
    
    console.log(`✅ Session deleted: ${sessionId}`);
    return true;
  } catch (error) {
    console.error('❌ Delete session error:', error);
    throw new Error(`Failed to delete session: ${error.message}`);
  }
};

/**
 * Clean up expired sessions and old transactions
 * @returns {Promise<Object>} Cleanup summary
 */
export const cleanupDatabase = async () => {
  try {
    const db = getFirestore();
    const now = new Date();
    const cutoffTime = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000); // 30 days ago
    
    let deletedSessions = 0;
    let deletedTransactions = 0;

    // Clean up expired sessions
    const expiredSessionsQuery = db.collection(COLLECTION_SESSIONS)
      .where('expiresAt', '<', now.toISOString());
    
    const expiredSessionsSnapshot = await expiredSessionsQuery.get();
    
    if (!expiredSessionsSnapshot.empty) {
      const batch1 = db.batch();
      expiredSessionsSnapshot.docs.forEach(doc => {
        batch1.delete(doc.ref);
      });
      await batch1.commit();
      deletedSessions = expiredSessionsSnapshot.size;
    }

    // Clean up old transactions (optional, be careful with this)
    if (process.env.ENABLE_TRANSACTION_CLEANUP === 'true') {
      const oldTransactionsQuery = db.collection(COLLECTION_TRANSACTIONS)
        .where('createdAt', '<', cutoffTime.toISOString())
        .limit(100); // Limit to avoid timeout
      
      const oldTransactionsSnapshot = await oldTransactionsQuery.get();
      
      if (!oldTransactionsSnapshot.empty) {
        const batch2 = db.batch();
        oldTransactionsSnapshot.docs.forEach(doc => {
          batch2.delete(doc.ref);
        });
        await batch2.commit();
        deletedTransactions = oldTransactionsSnapshot.size;
      }
    }

    const summary = {
      deletedSessions,
      deletedTransactions,
      timestamp: now.toISOString()
    };

    console.log(`✅ Database cleanup completed:`, summary);
    return summary;
  } catch (error) {
    console.error('❌ Database cleanup error:', error);
    throw new Error(`Failed to cleanup database: ${error.message}`);
  }
};