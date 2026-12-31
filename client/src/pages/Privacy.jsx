import React from "react";

export default function Privacy({ embedded = false }) {
  const card = (
    <div className={embedded ? "bg-white px-4 py-4 sm:px-6 sm:py-5 text-left" : "bg-white px-6 py-6 sm:px-12 sm:py-8 lg:px-16 lg:py-10 rounded-sm border border-slate-100 shadow-sm border-l-4 border-l-indigo-600 hover:border-l-teal-500 transition-all duration-300 text-left"}>
          {/* Header section */}
          <div className="border-b border-slate-200 pb-4 mb-6">
            <h1 className="font-outfit text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 mb-4">
              Privacy{" "}
              <span className="bg-gradient-to-r from-indigo-600 to-teal-500 bg-clip-text text-transparent">
                Policy
              </span>
            </h1>
            <p className="text-sm text-slate-500">
              Last updated: July 3, 2026
            </p>
          </div>

          {/* Content section */}
          <div className="prose prose-slate max-w-none space-y-6 text-slate-600 text-sm sm:text-base leading-relaxed">
            <p>
              This Privacy Policy explains how TaskSetu collects, uses, stores, shares, and protects information when you visit our website, create an account, use our application, interact with our services, or communicate with us.
            </p>

            <div>
              <h3 className="font-outfit text-slate-800 font-semibold mb-2">This Privacy Policy applies to:</h3>
              <ul className="list-disc pl-5 space-y-1 text-slate-600">
                <li>www.tasksetu.com</li>
                <li>tasksetu.com</li>
                <li>tasksetu.app</li>
                <li>Any related TaskSetu website, application, feature, product, or service that links to this Privacy Policy.</li>
              </ul>
            </div>

            <p>
              In this Privacy Policy, “TaskSetu”, “we”, “our”, and “us” refer to TaskSetu. “User”, “you”, and “your” refer to any individual, organization, administrator, team member, visitor, customer, or user of our services.
            </p>

            <p>
              TaskSetu is built to help individuals and teams capture tasks, manage follow-ups, assign ownership, track recurring work, use forms, manage approvals, collaborate, and improve accountability.
            </p>

            <p>
              By using TaskSetu, you agree to the collection and use of information in accordance with this Privacy Policy.
            </p>

            <hr className="border-slate-200 my-8" />

            {/* Section 1 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                1. Information We Collect
              </h2>
              <p>
                We collect information to provide, operate, improve, secure, and support TaskSetu.
              </p>

              <div className="space-y-6 pl-4 border-l border-slate-200">
                <div>
                  <h3 className="font-outfit text-sm font-bold text-slate-800 uppercase tracking-wider mb-2">
                    1.1 Account Information
                  </h3>
                  <p className="mb-2">When you register or use TaskSetu, we may collect:</p>
                  <ul className="list-disc pl-5 space-y-1 text-slate-600">
                    <li>Name</li>
                    <li>Email address</li>
                    <li>Mobile number, if provided</li>
                    <li>Password or authentication-related information</li>
                    <li>Organization name</li>
                    <li>Team or company details</li>
                    <li>Role or designation, if provided</li>
                    <li>Profile details added by you</li>
                    <li>Subscription or plan-related information</li>
                    <li>Login and account status information</li>
                  </ul>
                </div>

                <div>
                  <h3 className="font-outfit text-sm font-bold text-slate-800 uppercase tracking-wider mb-2">
                    1.2 Organization and Team Information
                  </h3>
                  <p className="mb-2">If you create or join an organization on TaskSetu, we may collect:</p>
                  <ul className="list-disc pl-5 space-y-1 text-slate-600">
                    <li>Organization name</li>
                    <li>Organization users</li>
                    <li>User roles and permissions</li>
                    <li>Team structure</li>
                    <li>Assigned users</li>
                    <li>License or subscription allocation</li>
                    <li>Admin actions</li>
                    <li>Invitations sent to users</li>
                    <li>User status within the organization</li>
                  </ul>
                  <p className="mt-2 text-slate-500 text-xs italic">
                    Organization administrators may have access to certain information related to users within their organization, including tasks, assignments, role-based access, activity status, and usage depending on the configuration of the organization.
                  </p>
                </div>

                <div>
                  <h3 className="font-outfit text-sm font-bold text-slate-800 uppercase tracking-wider mb-2">
                    1.3 Task and Work Data
                  </h3>
                  <p className="mb-2">TaskSetu allows users to create and manage work-related information. This may include:</p>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 list-disc pl-5 text-slate-600">
                    <li>Task titles</li>
                    <li>Task descriptions</li>
                    <li>Sub-tasks</li>
                    <li>Quick tasks</li>
                    <li>Recurring tasks</li>
                    <li>Milestone tasks</li>
                    <li>Approval tasks</li>
                    <li>Due dates</li>
                    <li>Priorities</li>
                    <li>Task ownership</li>
                    <li>Task status</li>
                    <li>Comments</li>
                    <li>Mentions</li>
                    <li>Follow-ups</li>
                    <li>Attachments</li>
                    <li>Activity history</li>
                    <li>Audit logs</li>
                    <li>Completion details</li>
                    <li>Dashboard and reporting data</li>
                  </ul>
                  <p className="mt-2 text-xs text-slate-500 italic">
                    You are responsible for ensuring that the information you add to TaskSetu is lawful, appropriate, and does not violate the rights of any third party.
                  </p>
                </div>

                <div>
                  <h3 className="font-outfit text-sm font-bold text-slate-800 uppercase tracking-wider mb-2">
                    1.4 Forms and Submission Data
                  </h3>
                  <p className="mb-2">If you use TaskSetu forms, we may collect and store:</p>
                  <ul className="list-disc pl-5 space-y-1 text-slate-600">
                    <li>Form titles</li>
                    <li>Form fields</li>
                    <li>Form configuration</li>
                    <li>Internal form submissions</li>
                    <li>External form submissions</li>
                    <li>Submitted responses</li>
                    <li>Files uploaded through forms</li>
                    <li>Timestamps</li>
                    <li>User or submitter details, where applicable</li>
                  </ul>
                  <p className="mt-2 text-xs text-slate-500 italic">
                    If you publish an external form, you are responsible for ensuring that the form collects only necessary and lawful information and that users submitting the form are properly informed.
                  </p>
                </div>

                <div>
                  <h3 className="font-outfit text-sm font-bold text-slate-800 uppercase tracking-wider mb-2">
                    1.5 Email-to-Task Data
                  </h3>
                  <p className="mb-2">TaskSetu may provide an email-to-task feature where emails sent to a designated TaskSetu email address can be converted into tasks. When this feature is used, we may process:</p>
                  <ul className="list-disc pl-5 space-y-1 text-slate-600">
                    <li>Sender email address</li>
                    <li>Recipient email address</li>
                    <li>Email subject</li>
                    <li>Email body</li>
                    <li>Email attachments</li>
                    <li>Email timestamps</li>
                    <li>Task data created from the email</li>
                    <li>Related metadata needed to process the email</li>
                  </ul>
                  <p className="mt-2 text-xs text-slate-500 italic">
                    Users must not forward or send sensitive, confidential, unlawful, or third-party personal information to TaskSetu unless they have the necessary rights and permissions to do so.
                  </p>
                </div>

                <div>
                  <h3 className="font-outfit text-sm font-bold text-slate-800 uppercase tracking-wider mb-2">
                    1.6 Payment and Billing Information
                  </h3>
                  <p className="mb-2">If you subscribe to a paid plan, payment may be processed through third-party payment service providers. We may collect or store:</p>
                  <ul className="list-disc pl-5 space-y-1 text-slate-600">
                    <li>Plan name</li>
                    <li>Subscription status</li>
                    <li>Billing amount</li>
                    <li>Invoice details</li>
                    <li>Payment status</li>
                    <li>Transaction reference number</li>
                    <li>Billing contact details</li>
                    <li>GST or tax details, if applicable</li>
                  </ul>
                  <p className="mt-2 text-xs text-slate-500 italic">
                    We generally do not store full card numbers, UPI credentials, banking passwords, or complete payment instrument details. Such data is processed by payment gateway or payment service providers according to their own policies and security standards.
                  </p>
                </div>

                <div>
                  <h3 className="font-outfit text-sm font-bold text-slate-800 uppercase tracking-wider mb-2">
                    1.7 Communication Information
                  </h3>
                  <p className="mb-2">When you contact us, we may collect:</p>
                  <ul className="list-disc pl-5 space-y-1 text-slate-600">
                    <li>Your name</li>
                    <li>Email address</li>
                    <li>Organization name</li>
                    <li>Message content</li>
                    <li>Support request details</li>
                    <li>Feedback</li>
                    <li>Screenshots or attachments shared by you</li>
                    <li>Communication history</li>
                  </ul>
                  <p className="mt-2 text-xs text-slate-500">
                    For all official communication, you may contact us at:{" "}
                    <a href="mailto:support@tasksetu.com" className="text-indigo-600 hover:underline">
                      support@tasksetu.com
                    </a>
                  </p>
                </div>

                <div>
                  <h3 className="font-outfit text-sm font-bold text-slate-800 uppercase tracking-wider mb-2">
                    1.8 Technical and Usage Information
                  </h3>
                  <p className="mb-2">When you use our website or application, we may automatically collect:</p>
                  <ul className="list-disc pl-5 space-y-1 text-slate-600">
                    <li>IP address</li>
                    <li>Browser type</li>
                    <li>Device type</li>
                    <li>Operating system</li>
                    <li>Pages visited</li>
                    <li>Features used</li>
                    <li>Login time</li>
                    <li>Session activity</li>
                    <li>Referring URLs</li>
                    <li>Error logs</li>
                    <li>Performance data</li>
                    <li>Approximate location derived from IP address</li>
                    <li>Cookies or similar tracking information</li>
                  </ul>
                  <p className="mt-2 text-xs text-slate-500 italic">
                    This information helps us operate the service, improve performance, detect abuse, and maintain security.
                  </p>
                </div>
              </div>
            </section>

            {/* Section 2 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                2. How We Use Information
              </h2>
              <p>We use collected information for the following purposes:</p>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 list-disc pl-5 text-slate-600">
                <li>To create and manage user accounts</li>
                <li>To provide access to TaskSetu features</li>
                <li>To create, assign, track, and manage tasks</li>
                <li>To support team collaboration</li>
                <li>To manage organizations, roles, permissions, and licenses</li>
                <li>To process forms and submissions</li>
                <li>To enable email-to-task functionality</li>
                <li>To provide dashboards, reports, reminders, and notifications</li>
                <li>To send account-related emails</li>
                <li>To send password reset or verification emails</li>
                <li>To provide support and respond to queries</li>
                <li>To process subscriptions, invoices, and payments</li>
                <li>To improve product functionality</li>
                <li>To monitor service performance</li>
                <li>To prevent fraud, misuse, unauthorized access, and security incidents</li>
                <li>To comply with legal obligations</li>
                <li>To enforce our Terms & Conditions</li>
                <li>To communicate important service updates</li>
                <li>To analyze usage trends and improve user experience</li>
              </ul>
              <p className="font-semibold text-slate-800">We do not sell your personal information.</p>
            </section>

            {/* Section 3 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                3. Legal Basis and Consent
              </h2>
              <p>Where applicable, we process personal data based on:</p>
              <ul className="list-disc pl-5 space-y-1 text-slate-600">
                <li>Your consent</li>
                <li>Performance of a contract or provision of services requested by you</li>
                <li>Compliance with legal obligations</li>
                <li>Legitimate business purposes such as security, service improvement, fraud prevention, and support</li>
                <li>User or organization instructions, especially for team and workspace data</li>
              </ul>
              <p>
                You may withdraw consent where processing is based on consent, subject to legal, contractual, or technical limitations.
              </p>
            </section>

            {/* Section 4 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                4. Cookies and Similar Technologies
              </h2>
              <p>TaskSetu may use cookies and similar technologies to:</p>
              <ul className="list-disc pl-5 space-y-1 text-slate-600">
                <li>Keep users signed in</li>
                <li>Maintain session security</li>
                <li>Remember preferences</li>
                <li>Improve website performance</li>
                <li>Understand website usage</li>
                <li>Detect suspicious activity</li>
                <li>Improve user experience</li>
              </ul>
              <p>
                You may control cookies through your browser settings. However, disabling certain cookies may affect login, session management, or functionality.
              </p>
            </section>

            {/* Section 5 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                5. Notifications and Emails
              </h2>
              <p>TaskSetu may send emails or notifications related to:</p>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 list-disc pl-5 text-slate-600">
                <li>Account verification</li>
                <li>Password reset</li>
                <li>Task assignments</li>
                <li>Task reminders</li>
                <li>Overdue tasks</li>
                <li>Mentions or comments</li>
                <li>Approval requests</li>
                <li>Form submissions</li>
                <li>Subscription and billing</li>
                <li>Product updates</li>
                <li>Security alerts</li>
                <li>Support responses</li>
              </ul>
              <p>
                Some service-related communications are necessary for the functioning of TaskSetu and may not be fully disabled while your account is active.
              </p>
            </section>

            {/* Section 6 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                6. Data Sharing and Disclosure
              </h2>
              <p>
                We do not sell your personal information. We may share information only in limited cases as described below.
              </p>

              <div className="space-y-4 pl-4 border-l border-slate-200">
                <div>
                  <h3 className="font-outfit text-sm font-bold text-slate-800 uppercase tracking-wider mb-1">
                    6.1 With Service Providers
                  </h3>
                  <p>
                    We may use trusted third-party service providers for hosting, database storage, email delivery, payment processing, analytics, error monitoring, customer support, security, and infrastructure operations. These service providers may process information only for the purpose of helping us provide TaskSetu services.
                  </p>
                </div>

                <div>
                  <h3 className="font-outfit text-sm font-bold text-slate-800 uppercase tracking-wider mb-1">
                    6.2 Within Organizations
                  </h3>
                  <p>
                    If you are part of an organization or team on TaskSetu, certain information may be visible to organization administrators, managers, assigned users, team members, and approvers, based on role and permissions. This may include tasks, comments, assignments, approvals, form responses, attachments, activity logs, and reports.
                  </p>
                </div>

                <div>
                  <h3 className="font-outfit text-sm font-bold text-slate-800 uppercase tracking-wider mb-1">
                    6.3 Legal and Compliance Requirements
                  </h3>
                  <p>
                    We may disclose information if required to comply with applicable law, respond to lawful requests by public authorities, protect our legal rights, prevent fraud or misuse, investigate security incidents, enforce our Terms & Conditions, or protect users, the public, or TaskSetu.
                  </p>
                </div>

                <div>
                  <h3 className="font-outfit text-sm font-bold text-slate-800 uppercase tracking-wider mb-1">
                    6.4 Business Transfers
                  </h3>
                  <p>
                    If TaskSetu is involved in a merger, acquisition, restructuring, financing, sale of assets, or similar business transaction, user information may be transferred as part of that transaction, subject to appropriate safeguards.
                  </p>
                </div>
              </div>
            </section>

            {/* Section 7 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                7. Data Storage and Security
              </h2>
              <p>
                We take reasonable technical and organizational measures to protect information against unauthorized access, loss, misuse, alteration, or disclosure.
              </p>
              <p className="mb-2">Security measures may include:</p>
              <ul className="list-disc pl-5 space-y-1 text-slate-600">
                <li>Access controls</li>
                <li>Authentication</li>
                <li>Role-based permissions</li>
                <li>Encrypted connections where applicable</li>
                <li>Secure hosting infrastructure</li>
                <li>Monitoring and logging</li>
                <li>Backup and recovery practices</li>
                <li>Limited access to production systems</li>
              </ul>
              <p>
                However, no system is completely secure. We cannot guarantee absolute security of information transmitted or stored through TaskSetu.
              </p>
              <p className="font-semibold text-slate-800">
                You are responsible for keeping your login credentials confidential and for all activity under your account.
              </p>
            </section>

            {/* Section 8 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                8. Data Retention
              </h2>
              <p>We retain information for as long as necessary to:</p>
              <ul className="list-disc pl-5 space-y-1 text-slate-600">
                <li>Provide TaskSetu services</li>
                <li>Maintain your account</li>
                <li>Support organization workspaces</li>
                <li>Meet legal, tax, audit, and compliance requirements</li>
                <li>Resolve disputes</li>
                <li>Enforce agreements</li>
                <li>Maintain security and backups</li>
              </ul>
              <p>
                Some information may remain in backups or logs for a limited period after deletion.
              </p>
              <p>
                If your account is part of an organization, retention and deletion of workspace data may be controlled by the organization administrator, subject to applicable law and our internal policies.
              </p>
            </section>

            {/* Section 9 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                9. User Rights
              </h2>
              <p>Depending on applicable law, you may have rights to:</p>
              <ul className="list-disc pl-5 space-y-1 text-slate-600">
                <li>Access your personal data</li>
                <li>Correct inaccurate information</li>
                <li>Request deletion of personal data</li>
                <li>Withdraw consent where applicable</li>
                <li>Request information about how your data is processed</li>
                <li>Raise concerns or grievances about data handling</li>
              </ul>
              <p>
                To make a privacy-related request, contact us at:{" "}
                <a href="mailto:support@tasksetu.com" className="text-indigo-600 hover:underline font-semibold">
                  support@tasksetu.com
                </a>
              </p>
              <p className="text-xs text-slate-500">
                We may need to verify your identity before responding to certain requests. Some requests may be subject to limitations where retention is required for legal, security, contractual, tax, or operational reasons.
              </p>
            </section>

            {/* Section 10 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                10. Organization Admin Controls
              </h2>
              <p>If you use TaskSetu through an organization, your organization may control:</p>
              <ul className="list-disc pl-5 space-y-1 text-slate-600">
                <li>User access</li>
                <li>User roles</li>
                <li>Task visibility</li>
                <li>Workspace data</li>
                <li>Form submissions</li>
                <li>License allocation</li>
                <li>Data retention within the organization</li>
                <li>User removal or deactivation</li>
              </ul>
              <p>
                If you have questions about data controlled by your organization, you may need to contact your organization administrator.
              </p>
            </section>

            {/* Section 11 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                11. Children’s Privacy
              </h2>
              <p>
                TaskSetu is intended for business, professional, team, and productivity use. It is not intended for children. Users should not create accounts or use TaskSetu if they are below the age permitted by applicable law.
              </p>
              <p>
                If we become aware that personal data of a child has been collected without appropriate authorization, we may take steps to delete or restrict such data.
              </p>
            </section>

            {/* Section 12 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                12. International Data Processing
              </h2>
              <p>
                TaskSetu may use service providers or infrastructure that process or store data in India or other countries. Where data is processed outside your jurisdiction, we aim to use reasonable safeguards as required by applicable law.
              </p>
              <p>
                By using TaskSetu, you understand that your information may be processed in locations where our service providers operate.
              </p>
            </section>

            {/* Section 13 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                13. Third-Party Links and Services
              </h2>
              <p>
                TaskSetu may contain links to third-party websites, services, payment gateways, integrations, or tools.
              </p>
              <p>
                We are not responsible for the privacy practices, content, security, or policies of third-party websites or services. You should review their privacy policies before using them.
              </p>
            </section>

            {/* Section 14 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                14. User Responsibilities
              </h2>
              <p>You agree not to upload, submit, or process information through TaskSetu that:</p>
              <ul className="list-disc pl-5 space-y-1 text-slate-600">
                <li>You do not have the right to use</li>
                <li>Violates applicable law</li>
                <li>Infringes third-party rights</li>
                <li>Contains unlawful, harmful, abusive, or offensive content</li>
                <li>Contains unnecessary sensitive personal information</li>
                <li>Contains confidential data without authorization</li>
                <li>Contains malware, harmful code, or security threats</li>
              </ul>
              <p className="font-semibold text-slate-800">
                You are responsible for the data you and your users add to TaskSetu.
              </p>
            </section>

            {/* Section 15 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                15. Changes to This Privacy Policy
              </h2>
              <p>
                We may update this Privacy Policy from time to time. When we make changes, we may update the “Last updated” date at the top of this page.
              </p>
              <p>
                If changes are significant, we may notify users through the website, application, email, or other reasonable means. Continued use of TaskSetu after changes means you accept the updated Privacy Policy.
              </p>
            </section>

            {/* Section 16 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                16. Contact Us
              </h2>
              <p>
                For privacy questions, support requests, data requests, or any other communication, contact us at:{" "}
                <a href="mailto:support@tasksetu.com" className="text-indigo-600 hover:underline font-bold">
                  support@tasksetu.com
                </a>
              </p>
              <p>
                TaskSetu will make reasonable efforts to respond to genuine requests and concerns in a timely manner.
              </p>
            </section>
          </div>
        </div>
  );

  if (embedded) {
    return card;
  }

  return (
    <div className="min-h-screen bg-slate-50/50 pt-8 pb-16 sm:pt-10 sm:pb-20">
      {/* Background decoration */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-96 bg-gradient-to-b from-indigo-50/40 to-transparent pointer-events-none -z-10" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {card}
      </div>
    </div>
  );
}
