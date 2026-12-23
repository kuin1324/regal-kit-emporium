import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";

const Footer = () => {
  const { t } = useTranslation();
  return (
    <footer className="border-t border-border bg-card/30 py-12">
      <div className="container mx-auto px-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          <div>
            <h3 className="font-display text-lg font-bold tracking-widest uppercase text-gradient-gold mb-4">
              The Home of Football Style
            </h3>
            <p className="text-sm text-muted-foreground leading-relaxed">{t("footer.tagline")}</p>
          </div>
          <div>
            <h4 className="font-display text-xs font-semibold tracking-[0.2em] uppercase text-foreground mb-4">{t("footer.shop")}</h4>
            <ul className="space-y-2">
              <li><Link to="/collectie" className="text-sm text-muted-foreground hover:text-primary transition-colors">{t("nav.collection")}</Link></li>
              <li><Link to="/special-edition" className="text-sm text-muted-foreground hover:text-primary transition-colors">{t("nav.specialEdition")}</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="font-display text-xs font-semibold tracking-[0.2em] uppercase text-foreground mb-4">{t("footer.info")}</h4>
            <ul className="space-y-2">
              <li><Link to="/request-shirt" className="text-sm text-muted-foreground hover:text-primary transition-colors">Request a shirt</Link></li>
              <li><Link to="/over-ons" className="text-sm text-muted-foreground hover:text-primary transition-colors">{t("nav.about")}</Link></li>
              <li><Link to="/favorieten" className="text-sm text-muted-foreground hover:text-primary transition-colors">{t("nav.favorites")}</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="font-display text-xs font-semibold tracking-[0.2em] uppercase text-foreground mb-4">{t("footer.follow")}</h4>
            <ul className="space-y-2">
              <li><a href="https://www.tiktok.com/@footballshirts119?is_from_webapp=1&sender_device=pc" target="_blank" rel="noopener noreferrer" className="text-sm text-muted-foreground hover:text-primary transition-colors">TikTok</a></li>
            </ul>
          </div>
        </div>
        <div className="mt-12 pt-6 border-t border-border text-center">
          <p className="text-xs text-muted-foreground">{t("footer.rights")}</p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
