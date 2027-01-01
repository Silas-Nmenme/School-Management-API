const emailStyles = `
  body { margin: 0 !important; padding: 0 !important; background: #f1f5f9 !important; color: #334155 !important; font: 15px/1.6 Arial, Helvetica, sans-serif !important; }
  body, body * { box-sizing: border-box; font-family: Arial, Helvetica, sans-serif !important; }
  h1, h2, h3, h4 { color: #0f172a !important; line-height: 1.3 !important; }
  p, li, td { line-height: 1.65 !important; }
  a { color: #1d4ed8; }
  .container, .email-container { width: 100% !important; max-width: none !important; margin: 0 !important; padding: 0 !important; background: transparent !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; }
  .header { text-align: left !important; border-bottom: 1px solid #e2e8f0 !important; padding: 0 0 18px !important; margin: 0 0 24px !important; background: transparent !important; animation: none !important; }
  .header h1 { margin: 0 !important; color: #0f172a !important; font-size: 24px !important; }
  .footer { margin-top: 28px !important; padding-top: 16px !important; border-top: 1px solid #e2e8f0 !important; text-align: left !important; color: #64748b !important; font-size: 13px !important; animation: none !important; }
  .button, .action-button, a.button, a.action-button { display: inline-block !important; padding: 11px 20px !important; border: 0 !important; border-radius: 6px !important; background: #1d4ed8 !important; color: #ffffff !important; font-weight: 600 !important; text-decoration: none !important; }
  .student-info, .credentials, .admin-details, .application-info, .visit-details, .login-details, .message-box, .message-details, .course-info, .profile-notification, .security-note, .action-required, .next-steps, .contact-info, .details-table, .staff-info, .responsibilities, .expiry, .warning, .suspicious-activity, .security-tips, .welcome-box, .features-list, .timeline, .role-badge, .login-container, .otp-container, .highlight-box, .applicant-section, .academic-section, .essay-section, .info-item, .status-badge { padding: 16px !important; margin: 18px 0 !important; border: 1px solid #e2e8f0 !important; border-radius: 8px !important; background: #f8fafc !important; color: #334155 !important; box-shadow: none !important; animation: none !important; }
  .warning, .suspicious-activity { border-color: #fed7aa !important; background: #fff7ed !important; color: #9a3412 !important; }
  .security-note, .action-required, .security-tips, .next-steps { border-color: #bfdbfe !important; background: #eff6ff !important; color: #1e3a8a !important; }
  .status-approved, .status-accepted { border-color: #bbf7d0 !important; background: #f0fdf4 !important; color: #166534 !important; }
  .status-rejected { border-color: #fecaca !important; background: #fef2f2 !important; color: #991b1b !important; }
  .status-pending { border-color: #fde68a !important; background: #fffbeb !important; color: #92400e !important; }
  .otp-code { color: #1d4ed8 !important; font-size: 32px !important; font-weight: 700 !important; letter-spacing: 5px !important; }
  img { max-width: 100% !important; height: auto !important; }
  @media only screen and (max-width: 640px) { .email-card { width: 100% !important; } .email-content { padding: 24px 18px !important; } }
`;

const bodyOpen = '<body style="margin:0;padding:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#334155"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;background:#f1f5f9"><tr><td align="center" style="padding:24px 12px"><table role="presentation" class="email-card" width="640" cellpadding="0" cellspacing="0" style="width:100%;max-width:640px;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px"><tr><td class="email-content" style="padding:32px">';
const bodyClose = '</td></tr></table></td></tr></table>';

const layoutEmail = (html) => {
  let document = String(html || '')
    .replace(/<link\b[^>]*>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, '');
  const styles = `<style>${emailStyles}</style>`;

  if (!/<html\b/i.test(document)) {
    return `<!doctype html><html lang="en"><head><meta charset="utf-8">${styles}</head>${bodyOpen}${document}${bodyClose}</body></html>`;
  }

  if (/<head\b/i.test(document)) {
    document = document.replace(/<\/head\s*>/i, `${styles}</head>`);
  } else {
    document = document.replace(/<html\b[^>]*>/i, match => `${match}<head><meta charset="utf-8">${styles}</head>`);
  }

  if (/<body\b[^>]*>/i.test(document)) {
    document = document.replace(/<body\b[^>]*>/i, bodyOpen);
    if (/<\/body\s*>/i.test(document)) {
      document = document.replace(/<\/body\s*>/i, `${bodyClose}</body>`);
    } else {
      document = document.replace(/<\/html\s*>/i, `${bodyClose}</body></html>`);
    }
  } else {
    document = document.replace(/<\/head\s*>/i, `</head>${bodyOpen}`);
    document = document.replace(/<\/html\s*>/i, `${bodyClose}</body></html>`);
  }

  return document;
};

module.exports = layoutEmail;
