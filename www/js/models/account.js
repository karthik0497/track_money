// Track-Money: Account Domain Model

export const ACCOUNT_TYPES = {
  DEBIT: [
    'Bank Account',
    'Savings Account',
    'PF Account',
    'Demat Account',
    'Cash',
    'Current Account',
    'Fixed Deposit',
    'Custom Asset'
  ],
  CREDIT: [
    'Credit Card',
    'Amazon Pay Later',
    'BNPL',
    'Personal Credit',
    'Personal Loan',
    'Custom Credit'
  ]
};

export class AccountModel {
  static create(data) {
    const isCredit = data.category === 'credit' || ACCOUNT_TYPES.CREDIT.includes(data.type);
    const category = isCredit ? 'credit' : 'debit';
    const id = data.id || `acc_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;

    if (category === 'debit') {
      return {
        id,
        name: data.name.trim(),
        category: 'debit',
        type: data.type || 'Bank Account',
        openingBalance: Number(data.openingBalance) || 0,
        currentBalance: Number(data.openingBalance) || 0,
        currency: data.currency || 'INR',
        description: data.description || '',
        color: data.color || '#3b82f6',
        icon: data.icon || (data.type === 'Cash' ? '💵' : '🏦'),
        createdAt: new Date().toISOString()
      };
    } else {
      const dueDay = AccountModel.parseDueDay(data);
      const statementDay = AccountModel.parseStatementDay(data);
      const statementOrd = `${AccountModel.formatDayOrdinal(statementDay)} of month`;
      const dueOrd = `${AccountModel.formatDayOrdinal(dueDay)} of month`;

      return {
        id,
        name: data.name.trim(),
        category: 'credit',
        type: data.type || 'Credit Card',
        creditLimit: Number(data.creditLimit) || 0,
        openingOutstanding: Number(data.openingOutstanding) || 0,
        currentOutstanding: Number(data.openingOutstanding) || 0,
        availableCredit: Math.max(0, (Number(data.creditLimit) || 0) - (Number(data.openingOutstanding) || 0)),
        statementDay,
        statementDate: data.statementDate || statementOrd,
        billingCycle: data.billingCycle || data.statementDate || statementOrd,
        dueDay,
        dueDate: data.dueDate || dueOrd,
        interestRate: Number(data.interestRate) || 0,
        currency: data.currency || 'INR',
        description: data.description || '',
        color: data.color || '#dc2626',
        icon: data.icon || '💳',
        createdAt: new Date().toISOString()
      };
    }
  }

  static formatDayOrdinal(day) {
    const d = parseInt(day, 10);
    if (!Number.isFinite(d) || d < 1 || d > 31) return String(day ?? '');
    const mod100 = d % 100;
    if (mod100 >= 11 && mod100 <= 13) return `${d}th`;
    switch (d % 10) {
      case 1: return `${d}st`;
      case 2: return `${d}nd`;
      case 3: return `${d}rd`;
      default: return `${d}th`;
    }
  }

  static _formatLocalYMD(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  static _parseDay(explicitDay, dateStr, fallback) {
    const numDay = Number(explicitDay);
    if (Number.isInteger(numDay) && numDay >= 1 && numDay <= 31) {
      return numDay;
    }
    const rawStr = String(dateStr || '').trim();
    if (rawStr) {
      const isoMatch = rawStr.match(/^\d{4}-\d{2}-(\d{1,2})/);
      if (isoMatch) {
        const d = parseInt(isoMatch[1], 10);
        if (d >= 1 && d <= 31) return d;
      }
      const numMatch = rawStr.match(/\b(\d{1,2})(?:st|nd|rd|th)?\b/i);
      if (numMatch) {
        const d = parseInt(numMatch[1], 10);
        if (d >= 1 && d <= 31) return d;
      }
      const parsedDate = new Date(rawStr);
      if (!isNaN(parsedDate.getTime())) {
        return parsedDate.getDate();
      }
    }
    return fallback;
  }

  static parseDueDay(account) {
    if (!account) return 20;
    return AccountModel._parseDay(account.dueDay, account.dueDate, 20);
  }

  static parseStatementDay(account) {
    if (!account) return 1;
    return AccountModel._parseDay(account.statementDay, account.statementDate || account.billingCycle, 1);
  }

  /**
   * Calculates the Next Statement / Bill Generate Date for a credit account.
   * Automatically rolls over monthly without manual updates.
   */
  static getNextStatementDate(account, referenceDate = new Date()) {
    const statementDay = this.parseStatementDay(account);
    const now = new Date(referenceDate);
    const year = now.getFullYear();
    const month = now.getMonth();
    const todayDate = now.getDate();

    let targetYear = year;
    let targetMonth = month;
    if (todayDate > statementDay) {
      targetMonth = month + 1;
      if (targetMonth > 11) {
        targetMonth = 0;
        targetYear = year + 1;
      }
    }

    const daysInTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
    const validDay = Math.min(statementDay, daysInTargetMonth);
    const nextStatementDate = new Date(targetYear, targetMonth, validDay, 23, 59, 59);
    const todayMidnight = new Date(year, month, todayDate);
    const stmtMidnight = new Date(targetYear, targetMonth, validDay);
    const daysUntilStatement = Math.round((stmtMidnight.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24));

    const daysInThisMonth = new Date(year, month + 1, 0).getDate();
    const validThisMonthDay = Math.min(statementDay, daysInThisMonth);
    let lastYear = year;
    let lastMonth = month;
    let lastDay = validThisMonthDay;
    if (todayDate < validThisMonthDay) {
      lastMonth = month - 1;
      if (lastMonth < 0) {
        lastMonth = 11;
        lastYear = year - 1;
      }
      lastDay = Math.min(statementDay, new Date(lastYear, lastMonth + 1, 0).getDate());
    }

    return {
      date: nextStatementDate,
      dateString: AccountModel._formatLocalYMD(stmtMidnight),
      lastDateString: AccountModel._formatLocalYMD(new Date(lastYear, lastMonth, lastDay)),
      statementDay: validDay,
      daysUntilStatement,
      isGeneratedToday: daysUntilStatement === 0,
      isGeneratingSoon: daysUntilStatement >= 0 && daysUntilStatement <= 5
    };
  }

  /**
   * Calculates the exact Next Payment Due Date for a credit account.
   * Never needs to be updated every month: automatically rolls over to the current or next month.
   */
  static getNextDueDate(account, referenceDate = new Date()) {
    const dueDay = this.parseDueDay(account);
    const now = new Date(referenceDate);
    const year = now.getFullYear();
    const month = now.getMonth();
    const todayDate = now.getDate();

    let targetYear = year;
    let targetMonth = month;

    if (todayDate > dueDay) {
      const isRecentlyOverdue = (todayDate - dueDay) <= 7 && (account.currentOutstanding || 0) > 0;
      if (!isRecentlyOverdue) {
        targetMonth = month + 1;
        if (targetMonth > 11) {
          targetMonth = 0;
          targetYear = year + 1;
        }
      }
    }

    const daysInTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
    const validDay = Math.min(dueDay, daysInTargetMonth);

    const nextDueDate = new Date(targetYear, targetMonth, validDay, 23, 59, 59);
    const todayMidnight = new Date(year, month, todayDate);
    const dueMidnight = new Date(targetYear, targetMonth, validDay);
    const diffMs = dueMidnight.getTime() - todayMidnight.getTime();
    const daysUntilDue = Math.round(diffMs / (1000 * 60 * 60 * 24));

    return {
      date: nextDueDate,
      dateString: AccountModel._formatLocalYMD(dueMidnight),
      dueDay: validDay,
      daysUntilDue,
      isOverdue: daysUntilDue < 0,
      isDueToday: daysUntilDue === 0,
      isDueSoon: daysUntilDue >= 0 && daysUntilDue <= 10
    };
  }

  static formatCurrency(amount, currency = null) {
    const num = Number(amount) || 0;
    const storedCurrency = typeof localStorage !== 'undefined' ? localStorage.getItem('tm_currency') : null;
    const activeCurrency = currency || storedCurrency || '₹';
    // Format according to standard currency locale
    const locale = activeCurrency === '₹' ? 'en-IN' : 'en-US';
    return activeCurrency + '\u00A0' + num.toLocaleString(locale, {
      maximumFractionDigits: 2,
      minimumFractionDigits: 0
    });
  }
}
