4. Recommended implementation roadmap
   Phase 1 — Dynamic workflow execution

- [x] @workflow/expressions
- [x] Expression editor in the playground
- [x] Dynamic node configuration
- [x] Previous node output referencing
      For example, users should be able to configure a node using expressions such as:
      {
      "email": "{{ $json.email }}",
      "name": "{{ $node['Get User'].json.name }}",
      "executionId": "{{ $execution.id }}"
      }
      Phase 2 — External integrations
- [ ] @workflow/credentials
- [ ] @workflow/http-client
- [ ] HTTP Request node
- [ ] Credential management UI
- [ ] API key and OAuth support
      Phase 3 — Automation
- [ ] @workflow/triggers
- [ ] @workflow/scheduler
- [ ] Webhook trigger
- [ ] Schedule trigger
- [ ] Workflow activation and deactivation
      Phase 4 — User management
- [ ] @workflow/auth
- [ ] User registration and login
- [ ] Workspace management
- [ ] Role-based permissions
- [ ] Resource ownership and isolation
      Phase 5 — Extensibility and AI
- [ ] @workflow/node-sdk
- [ ] @workflow/storage
- [ ] @workflow/ai
- [ ] Custom integration nodes
- [ ] AI Agent nodes
- [ ] Model provider integrations, verify phase
