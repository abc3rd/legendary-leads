// Which table and columns each record type uses. Generated from base44/entities.
export const schema = {
  CallLog: {
    table: 'legendary_call_log',
    fields: {lead_id: 'text', lead_name: 'text', lead_username: 'text', lead_phone: 'text', lead_category: 'text', voice_profile: 'text', script_template: 'text', script_text: 'text', status: 'text', duration_seconds: 'number', outcome: 'text', sentiment: 'text', sentiment_score: 'number', sentiment_summary: 'text', call_notes: 'text', follow_up_scheduled: 'boolean', follow_up_date: 'text', follow_up_task_id: 'text', assigned_to: 'text', called_at: 'text'},
  },
  ClientPortalAsset: {
    table: 'legendary_client_portal_asset',
    fields: {lead_id: 'text', lead_username: 'text', title: 'text', description: 'text', file_url: 'text', file_type: 'text', is_visible: 'boolean', uploaded_by: 'text', uploaded_by_name: 'text'},
  },
  EmailCampaign: {
    table: 'legendary_email_campaign',
    fields: {name: 'text', subject: 'text', body: 'text', status: 'text', scheduled_at: 'text', sent_at: 'text', target_filter: 'text', total_recipients: 'number', sent_count: 'number', opened_count: 'number', clicked_count: 'number', failed_count: 'number', from_name: 'text', reply_to: 'text', sequence_step: 'number', parent_campaign_id: 'text', tags: 'json'},
  },
  FollowUpLog: {
    table: 'legendary_follow_up_log',
    fields: {lead_id: 'text', lead_username: 'text', lead_email: 'text', lead_phone: 'text', sequence_id: 'text', sequence_name: 'text', template_id: 'text', channel: 'text', status: 'text', subject: 'text', body: 'text', error: 'text'},
  },
  FollowUpSequence: {
    table: 'legendary_follow_up_sequence',
    fields: {name: 'text', description: 'text', trigger_type: 'text', trigger_status: 'text', delay_days: 'number', template_id: 'text', template_name: 'text', is_active: 'boolean', filter_has_email: 'boolean', filter_has_phone: 'boolean', filter_category: 'text'},
  },
  FollowUpTemplate: {
    table: 'legendary_follow_up_template',
    fields: {name: 'text', channel: 'text', subject: 'text', body: 'text'},
  },
  Lead: {
    table: 'legendary_lead',
    fields: {username: 'text', name: 'text', bio: 'text', category: 'text', followerCount: 'number', followingCount: 'number', website: 'text', email: 'text', phone: 'text', tag: 'text', status: 'text', assigned_to: 'text', assigned_name: 'text', platform_source: 'text', sentiment: 'text', sentiment_score: 'number', sentiment_summary: 'text', sentiment_analyzed_at: 'text', lead_score: 'number', lead_grade: 'text', lead_score_summary: 'text', lead_score_at: 'text', churn_risk: 'text', churn_reason: 'text', churn_risk_at: 'text', days_since_contact: 'number'},
  },
  LeadAssignment: {
    table: 'legendary_lead_assignment',
    fields: {assignee_email: 'text', assignee_name: 'text', description: 'text', category_expertise: 'json', active_lead_count: 'number', is_active: 'boolean', last_assigned_at: 'text'},
  },
  LeadNote: {
    table: 'legendary_lead_note',
    fields: {lead_id: 'text', lead_name: 'text', lead_username: 'text', author_email: 'text', author_name: 'text', body: 'text', is_pinned: 'boolean', activity_type: 'text', activity_meta: 'text'},
  },
  LegendsMember: {
    table: 'legendary_legends_member',
    fields: {email: 'text', source: 'text', status: 'text', paid_through: 'text', wp_sale_id: 'text', wp_item: 'text', last_event: 'text', last_event_at: 'text'},
  },
  Message: {
    table: 'legendary_message',
    fields: {sender_email: 'text', sender_name: 'text', recipient_email: 'text', recipient_name: 'text', subject: 'text', body: 'text', is_read: 'boolean', thread_id: 'text', parent_id: 'text'},
  },
  NicheWatch: {
    table: 'legendary_niche_watch',
    fields: {name: 'text', keywords: 'json', platforms: 'json', min_followers: 'number', max_followers: 'number', leads_per_run: 'number', tag: 'text', trigger_sequence: 'boolean', is_active: 'boolean', last_run_at: 'text', total_leads_found: 'number', run_frequency: 'text'},
  },
  Task: {
    table: 'legendary_task',
    fields: {title: 'text', description: 'text', task_type: 'text', status: 'text', priority: 'text', assigned_to: 'text', lead_id: 'text', lead_name: 'text', lead_username: 'text', due_date: 'text', completed_at: 'text', notes: 'text'},
  },
  WebhookConfig: {
    table: 'legendary_webhook_config',
    fields: {name: 'text', description: 'text', url: 'text', events: 'json', secret: 'text', is_active: 'boolean', delivery_count: 'number', failure_count: 'number', last_triggered_at: 'text'},
  },
  WorkflowRule: {
    table: 'legendary_workflow_rule',
    fields: {name: 'text', description: 'text', trigger_type: 'text', trigger_status_from: 'text', trigger_status_to: 'text', trigger_score_above: 'number', trigger_score_below: 'number', action_type: 'text', sequence_id: 'text', sequence_name: 'text', assign_to_email: 'text', assign_to_name: 'text', add_tag_value: 'text', filter_category: 'text', filter_min_followers: 'number', is_active: 'boolean', run_count: 'number'},
  },
  User: {
    table: 'legendary_profiles',
    fields: {email: 'text', full_name: 'text', role: 'text'},
  },
};
