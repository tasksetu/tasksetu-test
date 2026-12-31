import React from "react";

export default function Terms({ embedded = false }) {
  const card = (
    <div className={embedded ? "bg-white px-4 py-4 sm:px-6 sm:py-5 text-left" : "bg-white px-6 py-6 sm:px-12 sm:py-8 lg:px-16 lg:py-10 rounded-sm border border-slate-100 shadow-sm border-l-4 border-l-indigo-600 hover:border-l-teal-500 transition-all duration-300 text-left"}>
          {/* Header section */}
          <div className="border-b border-slate-200 pb-4 mb-6">
            <h1 className="font-outfit text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 mb-4">
              Terms &{" "}
              <span className="bg-gradient-to-r from-indigo-600 to-teal-500 bg-clip-text text-transparent">
                Conditions
              </span>
            </h1>
            <p className="text-sm text-slate-500">
              Last updated: 1 July 2026
            </p>
          </div>

          {/* Content section */}
          <div className="prose prose-slate max-w-none space-y-6 text-slate-600 text-sm sm:text-base leading-relaxed">
            <p>
              These Terms & Conditions govern your access to and use of TaskSetu, including our website, application, features, products, and services.
            </p>

            <div>
              <h3 className="font-outfit text-slate-800 font-semibold mb-2">These Terms apply to:</h3>
              <ul className="list-disc pl-5 space-y-1 text-slate-600">
                <li>www.tasksetu.com</li>
                <li>tasksetu.com</li>
                <li>tasksetu.app</li>
                <li>Any related TaskSetu website, application, feature, product, or service that links to these Terms.</li>
              </ul>
            </div>

            <p>
              In these Terms, “TaskSetu”, “we”, “our”, and “us” refer to TaskSetu. “User”, “you”, and “your” refer to any visitor, individual user, organization, administrator, team member, customer, or person using TaskSetu.
            </p>

            <p>
              By accessing or using TaskSetu, you agree to these Terms. If you do not agree, you must not use TaskSetu.
            </p>

            <hr className="border-slate-200 my-8" />

            {/* Section 1 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                1. About TaskSetu
              </h2>
              <p>
                TaskSetu is a task, follow-up, accountability, and execution management platform designed for individuals, professionals, teams, and organizations.
              </p>
              <p className="mb-2">TaskSetu may include features such as:</p>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 list-disc pl-5 text-slate-600">
                <li>Regular tasks</li>
                <li>Quick tasks</li>
                <li>Sub-tasks</li>
                <li>Recurring tasks</li>
                <li>Milestone tasks</li>
                <li>Approval tasks</li>
                <li>Task comments</li>
                <li>Attachments</li>
                <li>Mentions</li>
                <li>Follow-ups</li>
                <li>Forms and submissions</li>
                <li>Team collaboration</li>
                <li>Organization workspaces</li>
                <li>User roles and permissions</li>
                <li>Dashboards and reports</li>
                <li>Email-to-task functionality</li>
                <li>Notifications and reminders</li>
                <li>Subscription and plan-based controls</li>
              </ul>
              <p className="text-xs text-slate-500 italic">
                Features may vary based on the plan selected, product availability, user role, organization settings, and future updates.
              </p>
            </section>

            {/* Section 2 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                2. Eligibility
              </h2>
              <p>
                You may use TaskSetu only if you are legally capable of entering into a binding agreement under applicable law.
              </p>
              <p className="mb-2">If you are using TaskSetu on behalf of an organization, you confirm that:</p>
              <ul className="list-disc pl-5 space-y-1 text-slate-600">
                <li>You are authorized to accept these Terms on behalf of that organization.</li>
                <li>The organization agrees to be bound by these Terms.</li>
                <li>You have the authority to create workspaces, invite users, assign roles, or subscribe to paid plans, where applicable.</li>
              </ul>
              <p className="font-semibold text-slate-800">
                TaskSetu is intended for professional, business, productivity, and team use. It is not intended for use by children.
              </p>
            </section>

            {/* Section 3 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                3. Account Registration
              </h2>
              <p>To use certain features of TaskSetu, you may need to create an account.</p>
              <p className="mb-2">You agree to:</p>
              <ul className="list-disc pl-5 space-y-1 text-slate-600">
                <li>Provide accurate and complete information</li>
                <li>Keep your account information updated</li>
                <li>Use a valid email address</li>
                <li>Keep your login credentials secure</li>
                <li>Not share your password with unauthorized persons</li>
                <li>Notify us of any unauthorized access or suspected security issue</li>
              </ul>
              <p className="font-semibold text-slate-800">
                You are responsible for all activity that occurs under your account.
              </p>
              <p className="text-xs text-slate-500 italic">
                TaskSetu may suspend or terminate accounts that provide false information, misuse the service, violate these Terms, or create security or legal risks.
              </p>
            </section>

            {/* Section 4 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                4. User Roles and Organizations
              </h2>
              <p>TaskSetu may allow creation of organizations, teams, roles, and permissions.</p>
              <p className="mb-2">An organization administrator may be able to:</p>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 list-disc pl-5 text-slate-600">
                <li>Invite users</li>
                <li>Remove users</li>
                <li>Assign roles</li>
                <li>Manage licenses</li>
                <li>View organization-level data</li>
                <li>Access team tasks and reports</li>
                <li>Control permissions</li>
                <li>Configure workspace settings</li>
                <li>Manage billing or subscription details</li>
              </ul>
              <p>
                If you join an organization, your access to certain data and features may be controlled by the organization administrator.
              </p>
              <p className="text-xs text-slate-500 font-semibold">
                TaskSetu is not responsible for internal disputes between organization owners, administrators, managers, employees, contractors, or team members.
              </p>
            </section>

            {/* Section 5 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                5. Acceptable Use
              </h2>
              <p>You agree to use TaskSetu only for lawful and authorized purposes.</p>
              <p className="mb-2">You must not:</p>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 list-disc pl-5 text-slate-600">
                <li>Violate any applicable law or regulation</li>
                <li>Use TaskSetu for fraudulent or unlawful activities</li>
                <li>Upload or share illegal, harmful, abusive, defamatory, obscene, or offensive content</li>
                <li>Infringe intellectual property or privacy rights of others</li>
                <li>Upload malware, viruses, scripts, or harmful code</li>
                <li>Attempt to gain unauthorized access to systems, accounts, data, or networks</li>
                <li>Interfere with or disrupt TaskSetu services</li>
                <li>Reverse engineer, copy, modify, or exploit TaskSetu without permission</li>
                <li>Use automated scraping, bots, or abusive automation</li>
                <li>Misrepresent your identity or affiliation</li>
                <li>Use TaskSetu to send spam or unauthorized communications</li>
                <li>Upload confidential or sensitive third-party information without authorization</li>
                <li>Circumvent plan limits, security controls, or access restrictions</li>
                <li>Resell or commercially exploit TaskSetu without written permission</li>
              </ul>
              <p className="text-xs text-slate-500 italic">
                We may suspend or terminate access if we believe your use violates these Terms or creates risk for TaskSetu, users, or third parties.
              </p>
            </section>

            {/* Section 6 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                6. User Content and Data
              </h2>
              <p>
                You retain ownership of the content and data you submit to TaskSetu, including tasks, comments, forms, files, descriptions, submissions, and other workspace information.
              </p>
              <p className="mb-2">
                By using TaskSetu, you grant us a limited right to process your content and data only as needed to:
              </p>
              <ul className="list-disc pl-5 space-y-1 text-slate-600">
                <li>Provide the service</li>
                <li>Store and display your data</li>
                <li>Enable collaboration</li>
                <li>Process forms and tasks</li>
                <li>Send notifications</li>
                <li>Provide support</li>
                <li>Improve, secure, and maintain the platform</li>
                <li>Comply with legal obligations</li>
              </ul>
              <p className="font-semibold text-slate-800">
                You are responsible for ensuring that you have the necessary rights, permissions, and legal basis to upload, process, or share any data through TaskSetu. TaskSetu does not claim ownership of your workspace data.
              </p>
            </section>

            {/* Section 7 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                7. Email-to-Task Usage
              </h2>
              <p>
                TaskSetu may provide an email-to-task feature that allows users to send or forward emails to a TaskSetu email address for automatic task creation.
              </p>
              <p className="mb-2">When using email-to-task, you agree that:</p>
              <ul className="list-disc pl-5 space-y-1 text-slate-600">
                <li>You have the right to send or forward the email content.</li>
                <li>You will not send unlawful, confidential, or sensitive third-party data without authorization.</li>
                <li>TaskSetu may process the email subject, body, sender details, attachments, and metadata to create tasks.</li>
                <li>Automatic task creation may not always be perfect.</li>
                <li>You are responsible for reviewing tasks created from emails.</li>
              </ul>
              <p className="text-xs text-slate-500 italic">
                TaskSetu is not responsible for errors caused by unclear email content, incorrect forwarding, unsupported formats, email delivery issues, or third-party email provider problems.
              </p>
            </section>

            {/* Section 8 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                8. Forms and External Submissions
              </h2>
              <p>
                TaskSetu may allow users to create forms and collect submissions from internal or external users.
              </p>
              <p className="mb-2">If you create or publish forms, you are responsible for:</p>
              <ul className="list-disc pl-5 space-y-1 text-slate-600">
                <li>The questions you ask</li>
                <li>The data you collect</li>
                <li>Informing submitters about the purpose of collection</li>
                <li>Obtaining any required consent</li>
                <li>Avoiding unnecessary sensitive information</li>
                <li>Ensuring lawful use of submitted data</li>
                <li>Managing access to form responses</li>
              </ul>
              <p className="text-xs text-slate-500 italic">
                TaskSetu may remove or restrict forms that appear unlawful, abusive, misleading, harmful, or in violation of these Terms.
              </p>
            </section>

            {/* Section 9 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                9. Attachments and Files
              </h2>
              <p>
                TaskSetu may allow users to upload files and attachments, subject to plan limits and technical restrictions.
              </p>
              <p className="mb-2">You agree not to upload files that:</p>
              <ul className="list-disc pl-5 space-y-1 text-slate-600">
                <li>Contain malware or harmful code</li>
                <li>Violate intellectual property rights</li>
                <li>Contain unlawful or offensive content</li>
                <li>Contain confidential third-party information without permission</li>
                <li>Exceed plan limits or technical limits</li>
                <li>Create security or operational risk</li>
              </ul>
              <p className="text-xs text-slate-500 italic">
                TaskSetu may scan, restrict, remove, or block files where necessary for security, compliance, or service integrity.
              </p>
            </section>

            {/* Section 10 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                10. Plans, Pricing, and Feature Limits
              </h2>
              <p>
                TaskSetu may offer free and paid plans. Features and limits may vary by plan. Plan pricing, features, limits, storage, usage caps, support level, number of users, and available functionality may change from time to time.
              </p>
              <p>
                Some features may be available only on selected plans. Feature availability may also depend on product rollout, configuration, technical readiness, and organization settings. TaskSetu may introduce, modify, restrict, or remove features at its discretion.
              </p>
            </section>

            {/* Section 11 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                11. Payments, Billing, and Taxes
              </h2>
              <p>
                If you subscribe to a paid plan, you agree to pay applicable fees according to the selected plan.
              </p>
              <p className="mb-2">Payment terms may include:</p>
              <ul className="list-disc pl-5 space-y-1 text-slate-600">
                <li>Monthly or annual billing</li>
                <li>Per-user pricing</li>
                <li>Organization-level billing</li>
                <li>Taxes, GST, or other applicable charges</li>
                <li>Payment gateway charges, if applicable</li>
                <li>Renewal terms</li>
                <li>Plan upgrade or downgrade rules</li>
              </ul>
              <p>
                Payments may be processed through third-party payment providers. By making payment, you may also be subject to the terms and policies of the payment provider. You are responsible for providing accurate billing and tax information.
              </p>
            </section>

            {/* Section 12 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                12. Renewals, Upgrades, Downgrades, and Cancellation
              </h2>
              <p>
                Paid subscriptions may renew automatically or manually depending on the available billing setup. You may be able to upgrade, downgrade, or cancel your plan according to the options available in TaskSetu or by contacting support.
              </p>
              <p className="mb-2">Downgrading or cancellation may result in:</p>
              <ul className="list-disc pl-5 space-y-1 text-slate-600">
                <li>Loss of access to paid features</li>
                <li>Reduced limits</li>
                <li>Restricted organization access</li>
                <li>Read-only access</li>
                <li>Disabled features</li>
                <li>Need to adjust users, licenses, storage, or data usage</li>
                <li>Account or workspace limitations</li>
              </ul>
              <p className="text-xs text-slate-500 italic">
                TaskSetu may provide grace periods, restriction periods, or other license adjustment rules depending on the plan and product policy.
              </p>
            </section>

            {/* Section 13 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                13. Refunds
              </h2>
              <p>
                Unless otherwise stated in a specific plan, invoice, offer, or written agreement, payments made to TaskSetu may be non-refundable. Refund requests, if any, will be reviewed on a case-by-case basis.
              </p>
              <p className="mb-2">TaskSetu may refuse refunds where:</p>
              <ul className="list-disc pl-5 space-y-1 text-slate-600">
                <li>A paid plan has already been used</li>
                <li>The request is made after a reasonable period</li>
                <li>The account violated these Terms</li>
                <li>The issue was caused by user error or misuse</li>
                <li>The service was substantially available</li>
              </ul>
              <p className="text-xs text-slate-500">
                This refund section may be updated when TaskSetu finalizes its commercial billing policy.
              </p>
            </section>

            {/* Section 14 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                14. Free Plan
              </h2>
              <p>
                TaskSetu may offer a free plan with limited features. We may change, restrict, suspend, or discontinue the free plan or any feature within it at any time.
              </p>
              <p className="mb-2">Free plan users may have limits on:</p>
              <ul className="grid grid-cols-2 gap-x-4 gap-y-1 list-disc pl-5 text-slate-600">
                <li>Number of tasks</li>
                <li>Quick tasks</li>
                <li>Recurring tasks</li>
                <li>Forms</li>
                <li>Email-to-task usage</li>
                <li>Storage</li>
                <li>Attachments</li>
                <li>Reports</li>
                <li>Team features</li>
                <li>Support level</li>
              </ul>
              <p className="text-xs text-slate-500 italic">
                The free plan is provided as-is and may not include the same availability, support, or functionality as paid plans.
              </p>
            </section>

            {/* Section 15 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                15. Service Availability
              </h2>
              <p>
                We aim to keep TaskSetu reliable and available, but we do not guarantee uninterrupted or error-free service.
              </p>
              <p className="mb-2">TaskSetu may be unavailable due to:</p>
              <ul className="list-disc pl-5 space-y-1 text-slate-600">
                <li>Maintenance</li>
                <li>Updates</li>
                <li>Infrastructure issues</li>
                <li>Third-party service failures</li>
                <li>Internet disruptions</li>
                <li>Security incidents</li>
                <li>Force majeure events</li>
                <li>Bugs or technical problems</li>
                <li>Changes in service providers</li>
              </ul>
              <p className="font-semibold text-slate-800">
                We are not liable for losses caused by temporary unavailability, data delays, failed notifications, or service interruptions.
              </p>
            </section>

            {/* Section 16 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                16. Notifications, Reminders, and Reports
              </h2>
              <p>
                TaskSetu may send notifications, reminders, reports, and alerts through email, in-app notifications, or other channels introduced later.
              </p>
              <p className="mb-2">You understand that:</p>
              <ul className="list-disc pl-5 space-y-1 text-slate-600">
                <li>Notifications may be delayed or fail due to technical reasons.</li>
                <li>Reminders are provided for convenience.</li>
                <li>Users remain responsible for reviewing their tasks and deadlines.</li>
                <li>TaskSetu is not responsible for missed deadlines, business losses, or consequences caused by reliance only on reminders or notifications.</li>
              </ul>
            </section>

            {/* Section 17 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                17. Third-Party Services and Integrations
              </h2>
              <p>
                TaskSetu may use or integrate with third-party services such as hosting providers, email delivery providers, payment gateways, analytics tools, authentication services, communication services, calendar or productivity integrations, or other infrastructure or business service providers.
              </p>
              <p className="font-semibold text-slate-800">
                TaskSetu is not responsible for the acts, omissions, downtime, security practices, pricing, or policies of third-party services. Your use of third-party services may be governed by their own terms and policies.
              </p>
            </section>

            {/* Section 18 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                18. Intellectual Property
              </h2>
              <p>
                TaskSetu, including its name, logo, design, software, user interface, features, workflows, text, graphics, branding, and related materials, is owned by TaskSetu or its licensors.
              </p>
              <p>
                You may not copy, reproduce, modify, distribute, sell, lease, reverse engineer, or create derivative works based on TaskSetu without written permission. Using TaskSetu does not give you ownership of our intellectual property. You may use TaskSetu only as permitted by these Terms.
              </p>
            </section>

            {/* Section 19 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                19. Feedback and Suggestions
              </h2>
              <p>
                If you provide feedback, suggestions, ideas, feature requests, or recommendations, you agree that TaskSetu may use them without restriction or compensation. This helps us improve the product.
              </p>
              <p>
                You should not submit ideas that you consider confidential unless we have a separate written agreement.
              </p>
            </section>

            {/* Section 20 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                20. Privacy
              </h2>
              <p>
                Your use of TaskSetu is also governed by our Privacy Policy. Please review the Privacy Policy to understand how we collect, use, store, and protect information.
              </p>
            </section>

            {/* Section 21 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                21. Account Suspension and Termination
              </h2>
              <p>We may suspend, restrict, or terminate your access to TaskSetu if:</p>
              <ul className="list-disc pl-5 space-y-1 text-slate-600">
                <li>You violate these Terms</li>
                <li>You misuse the service</li>
                <li>Your payment fails or subscription expires</li>
                <li>Your use creates security or legal risk</li>
                <li>You provide false information</li>
                <li>You interfere with service operations</li>
                <li>We are required to do so by law</li>
                <li>Your organization administrator removes your access</li>
                <li>We discontinue the service or relevant feature</li>
              </ul>
              <p>
                You may stop using TaskSetu at any time. Termination may result in loss of access to your account, workspace, features, or data, subject to applicable data retention and deletion practices.
              </p>
            </section>

            {/* Section 22 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                22. Data Backup and Export
              </h2>
              <p>
                TaskSetu may maintain backups for operational, security, or recovery purposes. However, users are responsible for maintaining their own copies of important business information where necessary.
              </p>
              <p>
                TaskSetu may provide export options depending on the plan, feature availability, and technical feasibility. We do not guarantee that deleted data can always be recovered.
              </p>
            </section>

            {/* Section 23 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                23. Disclaimers
              </h2>
              <p>TaskSetu is provided on an “as is” and “as available” basis.</p>
              <p className="mb-2">To the maximum extent permitted by law, we disclaim warranties of:</p>
              <ul className="list-disc pl-5 space-y-1 text-slate-600">
                <li>Uninterrupted service</li>
                <li>Error-free operation</li>
                <li>Fitness for a particular purpose</li>
                <li>Accuracy of reports or reminders</li>
                <li>Suitability for your specific business needs</li>
                <li>Complete protection from data loss or security incidents</li>
                <li>Compatibility with all systems, browsers, devices, or integrations</li>
              </ul>
              <p className="font-semibold text-slate-800">
                You are responsible for evaluating whether TaskSetu is suitable for your needs.
              </p>
            </section>

            {/* Section 24 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                24. Limitation of Liability
              </h2>
              <p>To the maximum extent permitted by law, TaskSetu will not be liable for:</p>
              <ul className="list-disc pl-5 space-y-1 text-slate-600">
                <li>Loss of profits, revenue, business, goodwill, or data</li>
                <li>Missed deadlines or reminders</li>
                <li>Business interruption</li>
                <li>Indirect, incidental, special, consequential, or punitive damages</li>
                <li>Unauthorized access caused by user negligence</li>
                <li>Issues caused by third-party services</li>
                <li>User-generated content or disputes within organizations</li>
              </ul>
              <p>
                Our total liability for any claim related to TaskSetu will be limited to the amount paid by you to TaskSetu for the relevant service during the period specified under applicable law or, if no amount was paid, to the maximum extent permitted by law.
              </p>
            </section>

            {/* Section 25 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                25. Indemnity
              </h2>
              <p>
                You agree to indemnify and hold TaskSetu harmless from claims, losses, damages, liabilities, costs, or expenses arising from: your use of TaskSetu, your violation of these Terms, your violation of applicable law, your uploaded content or data, your misuse of forms, email-to-task, or attachments, your infringement of third-party rights, your organization's use of TaskSetu, or unauthorized access caused by your failure to secure credentials.
              </p>
            </section>

            {/* Section 26 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                26. Changes to Features and Terms
              </h2>
              <p>
                We may update TaskSetu features, plans, pricing, policies, and these Terms from time to time. When we update these Terms, we may revise the “Last updated” date at the top of this page.
              </p>
              <p>
                If changes are significant, we may notify users through the website, application, email, or other reasonable means. Continued use of TaskSetu after changes means you accept the updated Terms.
              </p>
            </section>

            {/* Section 27 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                27. Governing Law and Jurisdiction
              </h2>
              <p>
                These Terms shall be governed by the laws of India. Subject to applicable law, courts located in Delhi, India shall have jurisdiction over disputes arising from or related to these Terms or your use of TaskSetu.
              </p>
            </section>

            {/* Section 28 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                28. Grievance and Contact
              </h2>
              <p>
                For questions, support, grievances, billing issues, privacy requests, or any other communication, contact us at:{" "}
                <a href="mailto:support@tasksetu.com" className="text-indigo-600 hover:underline font-bold">
                  support@tasksetu.com
                </a>
              </p>
              <p>
                Please include your name, account email, organization name if applicable, and a clear description of your request.
              </p>
            </section>

            {/* Section 29 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                29. Entire Agreement
              </h2>
              <p>
                These Terms, together with the Privacy Policy and any applicable plan, invoice, order, or written agreement, form the entire agreement between you and TaskSetu regarding your use of the service.
              </p>
              <p>
                If any provision of these Terms is found invalid or unenforceable, the remaining provisions will continue to apply.
              </p>
            </section>

            {/* Section 30 */}
            <section className="space-y-4">
              <h2 className="font-outfit text-xl font-bold text-indigo-600 border-l-4 border-teal-500 pl-3">
                30. Acceptance
              </h2>
              <p className="font-semibold text-slate-800">
                By accessing, registering for, or using TaskSetu, you confirm that you have read, understood, and agreed to these Terms & Conditions.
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
