const validator = require('validator');
const dns = require('dns');
const disposableDomains = require('disposable-email-domains');

const RESERVED_TEST_DOMAINS = new Set([
    'example.com',
    'example.org',
    'example.net',
    'example.edu',
    'test.com',
    'invalid',
    'localhost'
]);

/**
 * Validates an email address for format, disposable domain, and MX records.
 * @param {string} email
 * @param {{ requireDeliverableMx?: boolean }} [options]
 * @returns {Promise<{isValid: boolean, error: string|null}>}
 */
async function validateEmailStrict(email, options = {}) {
    const { requireDeliverableMx = false } = options;

    if (!email || typeof email !== 'string') {
        return { isValid: false, error: 'Email is required' };
    }

    const trimmedEmail = email.trim().toLowerCase();

    // 1. Syntax Check
    if (!validator.isEmail(trimmedEmail)) {
        return { isValid: false, error: 'Invalid email format' };
    }

    const domain = trimmedEmail.split('@')[1].toLowerCase();

    if (domain.endsWith('.local') || domain.endsWith('.invalid') || domain === 'localhost') {
        return { isValid: false, error: 'Please use a valid deliverable email address' };
    }

    if (requireDeliverableMx && RESERVED_TEST_DOMAINS.has(domain)) {
        return { isValid: false, error: 'Test/reserved email domains cannot receive verification codes. Please use a valid personal email (e.g., Gmail or Outlook).' };
    }

    // 2. Disposable Email Check
    const isDisposable = disposableDomains.includes(domain);
    if (isDisposable) {
        return { isValid: false, error: 'Disposable/temporary email providers are not allowed' };
    }

    // 3. MX Record Check
    try {
        const addresses = await new Promise((resolve, reject) => {
            dns.resolveMx(domain, (err, addresses) => {
                if (err) return reject(err);
                resolve(addresses);
            });
        });

        if (!addresses || addresses.length === 0) {
            return { isValid: false, error: 'Email domain does not exist or has no mail server' };
        }

        if (requireDeliverableMx) {
            // Reject RFC 7505 Null MX records (e.g. [{ exchange: '', priority: 0 }])
            const deliverableMx = addresses.filter(
                (record) => record && typeof record.exchange === 'string' && record.exchange.trim() !== '' && record.exchange.trim() !== '.'
            );
            if (deliverableMx.length === 0) {
                return { isValid: false, error: 'Email domain does not accept emails. Please use a valid personal email.' };
            }
        }
    } catch (err) {
        if (err.code === 'ENOTFOUND' || err.code === 'ENODATA') {
            return { isValid: false, error: 'Email domain does not exist or has no mail server' };
        }
        console.error(`MX lookup error for ${domain}:`, err);
        return { isValid: false, error: 'Could not verify email domain' };
    }

    return { isValid: true, error: null };
}

module.exports = { validateEmailStrict };
