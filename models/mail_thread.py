# -*- coding: utf-8 -*-
from odoo import api, models
from lxml import html
import re
import logging

_logger = logging.getLogger(__name__)


class MailThread(models.AbstractModel):
    _inherit = 'mail.thread'
    
    @api.model
    def _replace_odoo_references(self, value):
        """Replace Odoo references in text"""
        if not value or len(str(value)) < 20:
            return value
        
        # Convert bytes to string if needed
        is_bytes = isinstance(value, bytes)
        if is_bytes:
            value = value.decode()
            
        try:
            # Parse HTML content
            tree = html.fromstring(value)
            
            # Find and replace text in all text nodes
            for elem in tree.iter():
                if elem.text and 'odoo' in elem.text.lower():
                    elem.text = re.sub(r'\bOdoo\b', 'Nexidoo', elem.text)
                    elem.text = re.sub(r'\bodoo\b', 'nexidoo', elem.text)
                if elem.tail and 'odoo' in elem.tail.lower():
                    elem.tail = re.sub(r'\bOdoo\b', 'Nexidoo', elem.tail)
                    elem.tail = re.sub(r'\bodoo\b', 'nexidoo', elem.tail)
            
            # Find and remove "Powered by Odoo" elements
            powered_by_elements = tree.xpath('//a[contains(@href,"odoo.com")]')
            for element in powered_by_elements:
                parent = element.getparent()
                if parent is not None:
                    parent_of_parent = parent.getparent()
                    if parent_of_parent is not None:
                        parent_of_parent.remove(parent)
                    else:
                        parent.remove(element)
                        
            # Convert back to string
            value = html.tostring(tree, pretty_print=True, method='html', encoding='unicode')
        except Exception as e:
            _logger.debug(f"HTML parsing failed, using simple replacement: {e}")
            # Fall back to simple text replacement if HTML parsing fails
            value = value.replace('Odoo', 'Nexidoo')
            value = value.replace('odoo', 'nexidoo')
        
        # Convert back to bytes if original was bytes
        if is_bytes:
            value = value.encode()
            
        return value
        
    def message_post_with_source(self, source_ref, **kwargs):
        """Override to replace Odoo references in email templates (Odoo 18)"""
        post_values = kwargs.get('render_values', {})
        if post_values:
            for key in list(post_values.keys()):
                if isinstance(post_values[key], str):
                    post_values[key] = self._replace_odoo_references(post_values[key])
        
        return super().message_post_with_source(source_ref, **kwargs)


# MailRenderMixin override disabled for Odoo 18 compatibility
# TODO: Re-implement _render_template override with correct signature for Odoo 18
