export const common = {
  brandName: 'FORGE',
  brandTagline: 'Visual commerce for interiors and architectural surfaces',
  actions: {
    signIn: 'Sign in',
    signOut: 'Sign out',
    createAccount: 'Create account',
    save: 'Save changes',
    cancel: 'Cancel',
    continue: 'Continue',
    back: 'Back',
    retry: 'Try again',
    explore: 'Explore',
    openVisualizer: 'Open Visualizer',
    openDashboard: 'Business Dashboard',
    openAdmin: 'Admin Console',
  },
  status: {
    loading: 'Loading...',
    ready: 'Ready',
    mockMode: 'Mock AI Mode',
    phaseNotice: 'Foundation Active',
  },
  navigation: {
    home: 'Home',
    visualizer: 'Visualizer',
    dashboard: 'Dashboard',
    admin: 'Admin',
  },
  disclaimers: {
    aiApproximate:
      'Visualizations are illustrative previews. Lighting, scale, texture, and finish may vary from physical materials. Confirm samples before purchase.',
  },
} as const;

export const customer = {
  meta: {
    title: 'Room Visualizer',
    subtitle: 'Preview real products inside your own space.',
  },
  workflow: {
    stepUpload: 'Upload your room photo',
    stepBrowse: 'Browse the catalogue',
    stepSelect: 'Select a product',
    stepVisualize: 'Generate visualization',
    stepEnquire: 'Send an enquiry',
  },
  upload: {
    heading: 'Start with a photo of your room',
    description: 'Use a well-lit JPEG, PNG, or WebP photograph up to 10 MB.',
    buttonLabel: 'Choose room photo',
    helperText: 'Private to your session and scoped to {tenantName}.',
  },
  categories: {
    heading: 'Product categories',
    allLabel: 'All categories',
  },
  actions: {
    compare: 'Compare',
    regenerate: 'Regenerate',
    saveResult: 'Save result',
    shareResult: 'Share',
    submitEnquiry: 'Submit enquiry',
    uploading: 'Uploading...',
    submitting: 'Submitting...',
    generating: 'Generating preview...',
    visualizationPending: 'Upload a room photo and select a product to generate a preview.',
    generateButton: 'Generate visualization',
    copyShareLink: 'Copy share link',
    shareCopied: 'Share link copied.',
  },
  results: {
    heading: 'Visualization preview',
    originalLabel: 'Original room',
    previewLabel: 'Generated preview',
    pipelineLabel: 'Pipeline',
    providerLabel: 'Provider',
    statusLabel: 'Job status',
    historyHeading: 'Recent previews',
    sharePageHeading: 'Shared room visualization',
    shareExpired: 'This share link is invalid or has expired.',
  },
  products: {
    heading: 'Select a product',
    empty: 'No published products are available in this category yet.',
    selectedLabel: 'Selected',
  },
  enquiry: {
    heading: 'Send an enquiry',
    description: 'Share your contact details and our team will follow up with samples and pricing.',
    nameLabel: 'Your name',
    emailLabel: 'Email address',
    phoneLabel: 'Phone (optional)',
    messageLabel: 'Project notes',
    messagePlaceholder: 'Room dimensions, preferred finish, or timeline...',
    successMessage: 'Thank you. Your enquiry has been sent to {tenantName}.',
  },
} as const;

export const business = {
  meta: {
    title: 'Business Dashboard',
    subtitle: 'Manage your catalogue, branding, visualizations, and enquiries.',
  },
  navigation: {
    overview: 'Overview',
    catalogue: 'Catalogue',
    categories: 'Categories',
    projects: 'Projects',
    leads: 'Leads & Enquiries',
    notifications: 'Notifications',
    team: 'Team & Roles',
    apiKeys: 'API Keys',
    activityLogs: 'Activity Logs',
    branding: 'Branding',
    credits: 'Credits & Usage',
    settings: 'Settings',
  },
  workspace: {
    selectorLabel: 'Active workspace',
    createHeading: 'Create your first workspace',
    createDescription: 'Set up your tenant showroom to start adding products and receiving enquiries.',
    nameLabel: 'Business name',
    namePlaceholder: 'Studio Ceramic',
    slugLabel: 'Visualizer URL slug',
    slugPlaceholder: 'studio-ceramic',
    createButton: 'Create workspace',
    visualizerLinkLabel: 'Open public visualizer',
  },
  overview: {
    heading: 'Workspace Overview',
    description:
      'Your tenant workspace is isolated and active for catalogue, branding, room uploads, and leads.',
    cards: {
      products: 'Published Products',
      visualizations: 'Visualizations',
      leads: 'Open Enquiries',
      credits: 'Available Credits',
    },
  },
  catalogue: {
    heading: 'Product Catalogue',
    subtitle: 'Create products, upload verified images, and publish to your visualizer.',
    createButton: 'Add product',
    skuLabel: 'SKU',
    nameLabel: 'Product name',
    categoryLabel: 'Category',
    descriptionLabel: 'Description',
    statusLabel: 'Status',
    uploadAssetLabel: 'Upload product image',
    publishAction: 'Publish',
    archiveAction: 'Archive',
    draftAction: 'Move to draft',
    editAction: 'Edit',
    deleteAction: 'Delete',
    saveEditAction: 'Save product',
  },
  notificationsPanel: {
    heading: 'Notifications',
    subtitle: 'In-app activity alerts for your workspace.',
    markRead: 'Mark read',
    unreadLabel: 'Unread',
    empty: 'No notifications yet.',
  },
  teamPanel: {
    heading: 'Team & Roles',
    subtitle: 'Manage workspace members and role-based permissions.',
    addButton: 'Add member',
    emailLabel: 'Existing user email',
    roleLabel: 'Role',
    statusLabel: 'Status',
    rolesHeading: 'Available roles',
  },
  apiKeysPanel: {
    heading: 'API Keys',
    subtitle: 'Tenant-scoped credentials hashed at rest. Plaintext keys are shown once.',
    createButton: 'Create API key',
    nameLabel: 'Key name',
    revokeButton: 'Revoke',
    onceNotice: 'Copy this key now — it will never be shown again:',
    empty: 'No API keys created yet.',
  },
  projectsPanel: {
    heading: 'Projects',
    subtitle: 'Organize customer rooms and shortlisted products.',
    createButton: 'Create project',
    nameLabel: 'Project name',
    notesLabel: 'Notes',
    deleteButton: 'Delete',
  },
  categoriesPanel: {
    heading: 'Categories',
    subtitle: 'Global platform categories plus custom categories for your showroom.',
    createButton: 'Add custom category',
    nameLabel: 'Category name',
    slugLabel: 'Slug',
    pipelineLabel: 'Pipeline',
  },
  auditPanel: {
    heading: 'Activity Logs',
    subtitle: 'Immutable audit trail scoped to this workspace.',
    empty: 'No activity recorded yet.',
  },
  leads: {
    heading: 'Leads & Enquiries',
    subtitle: 'Track enquiries submitted through your branded visualizer.',
    statusLabel: 'Status',
    customerLabel: 'Customer',
    contactLabel: 'Contact',
    messageLabel: 'Message',
  },
  branding: {
    heading: 'Showroom Branding',
    subtitle: 'Customize how your business appears inside the customer visualizer.',
    nameLabel: 'Display name',
    primaryColorLabel: 'Primary color',
    accentColorLabel: 'Accent color',
    saveButton: 'Save branding',
    savedMessage: 'Branding settings updated.',
  },
  credits: {
    heading: 'Credits & Usage Ledger',
    subtitle: 'Immutable balance and transaction history for visualization jobs.',
    availableLabel: 'Available credits',
    reservedLabel: 'Reserved (in progress)',
    consumedLabel: 'Lifetime consumed',
    ledgerHeading: 'Transaction ledger',
    emptyLedger: 'No credit transactions recorded yet.',
  },
} as const;

export const admin = {
  meta: {
    title: 'Platform Admin',
    subtitle: 'Restricted super-admin console with independent authentication.',
  },
  navigation: {
    overview: 'System Overview',
    tenants: 'Tenants',
    users: 'Users',
    plans: 'Plans & Subscriptions',
    credits: 'Credit Ledger',
    aiUsage: 'AI Usage',
    cms: 'Content Management',
    settings: 'Platform Settings',
    auditLogs: 'Audit Logs',
    health: 'System Health',
  },
  auth: {
    heading: 'Admin Sign In',
    subtitle: 'Super-admin credentials required. Tenant sessions are rejected here.',
    submitLabel: 'Verify & Enter Admin',
  },
  overview: {
    heading: 'Platform Control Center',
    description:
      'All actions performed in this portal require platform permissions and are recorded in the audit log.',
    healthLabel: 'Runtime Health',
    isolationLabel: 'Tenant Isolation',
    isolationValue: 'Enforced server-side',
  },
} as const;

export const auth = {
  login: {
    heading: 'Sign in to FORGE',
    subtitle: 'Access your business dashboard to manage products and customer visualizations.',
    emailLabel: 'Work email',
    emailPlaceholder: 'you@company.com',
    passwordLabel: 'Password',
    passwordPlaceholder: 'Enter your password',
    submitLabel: 'Sign in',
    registerPrompt: 'Need a business workspace?',
    registerLink: 'Create account',
  },
  register: {
    heading: 'Create your business account',
    subtitle: 'Set up your credentials to launch a FORGE workspace.',
    nameLabel: 'Full name',
    namePlaceholder: 'Alex Rivera',
    submitLabel: 'Create account',
  },
  session: {
    authenticatedAs: 'Signed in as {email}',
    signedOut: 'You have been signed out safely.',
  },
} as const;

export const validation = {
  required: 'This field is required.',
  invalidEmail: 'Enter a valid email address.',
  passwordMinLength: 'Password must be at least 12 characters long.',
  invalidFileType: 'Only JPEG, PNG, and WebP images are supported.',
  fileTooLarge: 'The uploaded file exceeds the maximum allowed size.',
} as const;

export const notifications = {
  saved: 'Your changes have been saved.',
  sessionExpired: 'Your session expired. Please sign in again.',
  mockAiActive: 'Development Mock AI provider is active. No external paid API calls are made.',
  queued: 'Visualization job queued for processing.',
} as const;

export const errors = {
  generic: 'Something went wrong. Please try again.',
  network: 'Unable to reach the server. Check your connection and try again.',
  unauthorized: 'Authentication is required to access this resource.',
  forbidden: 'You do not have permission to perform this action.',
  adminRequired: 'Super-admin authorization is required.',
  notFound: 'The requested resource could not be found.',
  rateLimited: 'Too many requests. Please wait a moment and try again.',
  invalidCredentials: 'The email or password provided is incorrect.',
  serviceUnavailable: 'This service is temporarily unavailable.',
} as const;

export const emptyStates = {
  catalogue: {
    title: 'No products added yet',
    description: 'Create your first product and upload an image to publish it to your visualizer.',
  },
  leads: {
    title: 'No customer enquiries yet',
    description: 'Enquiries submitted from your visualizer will appear here.',
  },
  projects: {
    title: 'No saved projects yet',
    description: 'Customer visualization projects will be listed here once created.',
  },
  tenants: {
    title: 'No tenants provisioned yet',
    description: 'Business workspaces will appear here after tenant provisioning is enabled.',
  },
} as const;

export const onboarding = {
  landing: {
    badge: 'Multi-Tenant AI Visual Commerce',
    title: 'Let customers see your products in their own rooms.',
    subtitle:
      'FORGE helps tile, marble, flooring, paint, furniture, and interior businesses deliver accurate, branded room visualizations and convert interest into enquiries.',
    stepsHeading: 'How FORGE works',
    pillars: {
      isolationTitle: 'Strict Multi-Tenancy',
      isolationDescription:
        'Logical tenant isolation enforced at every API guard, service, and repository boundary.',
      fidelityTitle: 'Hybrid AI Architecture',
      fidelityDescription:
        'Surface compositing paired with provider-independent generative workflows behind a server-side AI gateway.',
      controlTitle: 'Operational Safety',
      controlDescription:
        'Separate admin realm, centralized copy dictionaries, immutable credit ledger, and fail-fast config validation.',
    },
  },
} as const;
