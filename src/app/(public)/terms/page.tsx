import type { Metadata } from "next";

import { LegalPage, LegalSection } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Terms and Conditions",
  description: "Terms governing your use of tvinfo.space.",
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms and Conditions"
      summary="These terms explain the rules for using tvinfo, creating an account, and interacting with our TV-series catalog."
    >
      <LegalSection title="1. Agreement to these terms">
        <p>
          By accessing tvinfo.space, creating an account, or using our services,
          you agree to these Terms and our Privacy Policy. If you do not agree,
          please do not use the service.
        </p>
      </LegalSection>
      <LegalSection title="2. The tvinfo service">
        <p>
          tvinfo is a TV-series encyclopedia that connects shows, seasons,
          episodes, cast, and crew. Features may include search, personal
          watchlists, account synchronization, and administrative catalog tools.
          We may improve, change, suspend, or discontinue features over time.
        </p>
      </LegalSection>
      <LegalSection title="3. Accounts and security">
        <p>
          You must provide accurate account information and keep your credentials
          secure. You are responsible for activity under your account. Notify us
          promptly if you believe your account has been accessed without
          permission. We may restrict or close accounts used fraudulently or in
          violation of these Terms.
        </p>
      </LegalSection>
      <LegalSection title="4. Acceptable use">
        <p>You may not:</p>
        <ul className="list-disc space-y-1 pl-6">
          <li>break applicable laws or infringe another person&apos;s rights;</li>
          <li>probe, disrupt, overload, or bypass the service&apos;s security;</li>
          <li>use automated access in a way that harms the service or its users;</li>
          <li>upload malicious code or attempt unauthorized account access; or</li>
          <li>misrepresent your identity or use tvinfo for deceptive activity.</li>
        </ul>
      </LegalSection>
      <LegalSection title="5. Catalog content and attribution">
        <p>
          TV metadata and imagery may come from third-party data providers,
          including TVmaze and TMDB, and remain subject to their respective terms
          and licenses. TVmaze-derived data is attributed under CC BY-SA. Names,
          artwork, trademarks, and other third-party materials belong to their
          respective owners. tvinfo does not claim ownership of them.
        </p>
      </LegalSection>
      <LegalSection title="6. Your watchlist and account data">
        <p>
          You retain control of personal watchlist choices you create. You grant
          us permission to store and process that information only as needed to
          provide, secure, and improve the service, as described in our Privacy
          Policy.
        </p>
      </LegalSection>
      <LegalSection title="7. Third-party services">
        <p>
          tvinfo may link to or rely on third-party services such as identity,
          database, hosting, and catalog providers. Their services are governed
          by their own terms, and we are not responsible for third-party sites or
          content outside our control.
        </p>
      </LegalSection>
      <LegalSection title="8. Disclaimers and liability">
        <p>
          The service is provided on an “as available” basis. Catalog information
          may be incomplete, delayed, or inaccurate. To the extent permitted by
          law, we disclaim implied warranties and are not liable for indirect,
          incidental, special, or consequential losses arising from use of the
          service.
        </p>
      </LegalSection>
      <LegalSection title="9. Changes and termination">
        <p>
          We may update these Terms as the service evolves. Material changes will
          be identified by a revised effective date. Continued use after an update
          means you accept the revised Terms. You may stop using tvinfo at any
          time, and we may suspend access when reasonably necessary to protect the
          service or enforce these Terms.
        </p>
      </LegalSection>
      <LegalSection title="10. Contact">
        <p>
          Questions about these Terms may be sent through the official contact
          method published on tvinfo.space. Do not send passwords or other secrets
          in a support request.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
