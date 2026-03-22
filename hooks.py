# -*- coding: utf-8 -*-
from odoo import api, SUPERUSER_ID
import base64
import os
import logging

_logger = logging.getLogger(__name__)


def post_init_hook(env):
    """Run after module installation - Odoo 18 uses env directly"""
    
    # 1. Initialize Nexi Bot (rename System partner)
    _init_nexi_bot(env)
    
    # 2. Set system parameters
    params = env['ir.config_parameter'].sudo()
    #params.set_param('web.base.title', 'Nexidoo')
    
    # 3. Update email templates - OPTIMIZED: Limit and batch process
    _update_email_templates(env)
            
    # 4. Update website settings if website module is installed
    try:
        website = env['website'].sudo().search([], limit=1)
        if website:
            favicon = _get_favicon_data()
            if favicon:
                website.favicon = favicon
    except Exception as e:
        _logger.warning(f"Could not update website favicon: {e}")
            
    # 5. Set company information
    company = env['res.company'].sudo().search([], limit=1)
    if company:
        favicon = _get_favicon_data()
        if favicon:
            try:
                company.write({
                    'favicon': favicon,
                })
            except Exception as e:
                _logger.warning(f"Could not update company favicon: {e}")
    
    # 6. Clean up old custom themes without user_id (assign to admin or delete)
    _cleanup_old_custom_themes(env)
    
    _logger.info("Nexidoo Complete Theme initialized successfully")


def _update_email_templates(env):
    """Update email templates in batches to avoid memory issues"""
    try:
        MailTemplate = env['mail.template'].sudo()
        
        # Process in batches of 50 to avoid memory overload
        batch_size = 50
        offset = 0
        
        while True:
            templates = MailTemplate.search([
                '|',
                ('body_html', 'ilike', 'Odoo'),
                ('body_html', 'ilike', 'odoo')
            ], limit=batch_size, offset=offset)
            
            if not templates:
                break
                
            for template in templates:
                if template.body_html:
                    try:
                        template.body_html = template.body_html.replace('Odoo', 'Nexidoo').replace('odoo', 'nexidoo')
                    except Exception as e:
                        _logger.warning(f"Could not update template {template.id}: {e}")
                        
            offset += batch_size
            env.cr.commit()  # Commit each batch to free memory
            
        _logger.info("Email templates updated successfully")
    except Exception as e:
        _logger.error(f"Error updating email templates: {e}")


def _cleanup_old_custom_themes(env):
    """Delete old custom themes that don't have a user_id"""
    try:
        ThemeConfig = env['nexidoo.theme.config'].sudo()
        
        # Find all custom themes without a user_id
        old_custom_themes = ThemeConfig.search([
            ('is_custom', '=', True),
            ('user_id', '=', False)
        ])
        
        if old_custom_themes:
            # Delete them as they can't be associated with any user
            old_custom_themes.unlink()
            _logger.info(f"Cleaned up {len(old_custom_themes)} old custom themes without user assignment")
    except Exception as e:
        _logger.warning(f"Could not cleanup old themes: {e}")


def _init_nexi_bot(env):
    """Rename System partner to Nexi"""
    try:
        bot_partner = env.ref('base.partner_root', raise_if_not_found=False)
        if bot_partner and bot_partner.exists():
            current_name = bot_partner.name
            if current_name in ('System', 'OdooBot'):
                bot_partner.write({
                    'name': 'Nexi',
                    'email': 'nexi@nexidoo.com',
                })
                # Try to set new bot avatar
                avatar = _get_avatar_data()
                if avatar:
                    bot_partner.image_1920 = avatar
                _logger.info(f"Renamed {current_name} to Nexi")
    except Exception as e:
        _logger.warning(f"Could not initialize Nexi bot: {e}")


def _get_avatar_data():
    """Get avatar data from file"""
    module_path = os.path.dirname(os.path.abspath(__file__))
    avatar_path = os.path.join(module_path, 'static', 'src', 'img', 'nexi_avatar.png')
    if os.path.exists(avatar_path):
        with open(avatar_path, 'rb') as f:
            return base64.b64encode(f.read())
    return False


def _get_favicon_data():
    """Get favicon data from file"""
    module_path = os.path.dirname(os.path.abspath(__file__))
    favicon_path = os.path.join(module_path, 'static', 'src', 'img', 'favicon.ico')
    if os.path.exists(favicon_path):
        with open(favicon_path, 'rb') as f:
            return base64.b64encode(f.read())
    return False
