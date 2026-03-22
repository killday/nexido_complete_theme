# -*- coding: utf-8 -*-
import odoo
from lxml import html
from odoo import http
from odoo.addons.web.controllers.database import Database
from odoo.tools.misc import file_open
from odoo.exceptions import AccessDenied
from odoo.addons.base.models.ir_qweb import render as qweb_render


class NexidooDatabase(Database):
    """
    Override the Database controller to use Nexidoo branded templates
    """
    
    def _render_template(self, **d):
        """
        Override to use custom Nexidoo template for the database manager
        """
        d.setdefault('manage', True)
        d['insecure'] = odoo.tools.config.verify_admin_password('admin')
        d['list_db'] = odoo.tools.config['list_db']
        d['langs'] = odoo.service.db.exp_list_lang()
        d['countries'] = odoo.service.db.exp_list_countries()
        d['pattern'] = '^[a-zA-Z0-9][a-zA-Z0-9_.-]+$'
        
        # databases list
        try:
            d['databases'] = http.db_list()
            d['incompatible_databases'] = odoo.service.db.list_db_incompatible(d['databases'])
        except AccessDenied:
            d['databases'] = [http.request.db] if http.request.db else []

        templates = {}

        # Use Nexidoo branded template
        try:
            with file_open("nexidoo_complete_theme/static/public/database_manager.qweb.html", "r") as fd:
                templates['database_manager'] = fd.read()
        except FileNotFoundError:
            # Fall back to default template if custom one doesn't exist
            with file_open("web/static/src/public/database_manager.qweb.html", "r") as fd:
                templates['database_manager'] = fd.read()
                
        with file_open("web/static/src/public/database_manager.master_input.qweb.html", "r") as fd:
            templates['master_input'] = fd.read()
        with file_open("web/static/src/public/database_manager.create_form.qweb.html", "r") as fd:
            templates['create_form'] = fd.read()

        def load(template_name):
            fromstring = html.document_fromstring if template_name == 'database_manager' else html.fragment_fromstring
            return (fromstring(templates[template_name]), template_name)

        return qweb_render('database_manager', d, load)
