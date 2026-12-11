ALTER TABLE public.user_page_preferences ADD COLUMN IF NOT EXISTS chart_settings jsonb;
ALTER TABLE public.price_alerts DROP CONSTRAINT price_alerts_kind_check;
ALTER TABLE public.price_alerts ADD CONSTRAINT price_alerts_kind_check CHECK (kind IN ('buy','sell_if','take_profit','trend_up','price_level'));
CREATE OR REPLACE FUNCTION public.save_trade_side_effects() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.goal <> 'trade' THEN RETURN NEW; END IF;
 IF NEW.decision IN ('take','buy','watch') AND (NEW.trade_entry IS NULL OR NEW.trade_stop IS NULL OR NEW.trade_target IS NULL OR NEW.trade_stop<=0 OR NEW.trade_stop>=NEW.trade_entry OR NEW.trade_target<=NEW.trade_entry) THEN RAISE EXCEPTION 'A complete valid plan is needed to set alerts'; END IF;
 IF NEW.decision IN ('take','buy') AND (NEW.trade_shares IS NULL OR NEW.trade_shares<1) THEN RAISE EXCEPTION 'Add an account size that allows at least one share before saving Buy'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.user_id::text || ':' || NEW.ticker,0));
 UPDATE public.price_alerts SET status='cancelled' WHERE user_id=NEW.user_id AND ticker=NEW.ticker AND status='active' AND kind <> 'price_level';
 IF NEW.decision IN ('take','buy','watch') THEN
 INSERT INTO public.price_alerts(user_id,ticker,kind,price,decision_id) VALUES (NEW.user_id,NEW.ticker,'buy',NEW.trade_entry,NEW.id),(NEW.user_id,NEW.ticker,'trend_up',NULL,NEW.id);
 END IF;
 IF NEW.decision IN ('take','buy') THEN
 INSERT INTO public.price_alerts(user_id,ticker,kind,price,decision_id) VALUES (NEW.user_id,NEW.ticker,'sell_if',NEW.trade_stop,NEW.id),(NEW.user_id,NEW.ticker,'take_profit',NEW.trade_target,NEW.id);
 INSERT INTO public.trade_journal(user_id,ticker,decision_id,entry,stop,target,shares,with_trend,note) VALUES(NEW.user_id,NEW.ticker,NEW.id,NEW.trade_entry,NEW.trade_stop,NEW.trade_target,NEW.trade_shares,NEW.trade_with_trend,NEW.bull_case);
 END IF;
 RETURN NEW;
END $$;