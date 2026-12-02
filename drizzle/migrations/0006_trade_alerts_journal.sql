CREATE TABLE public.price_alerts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, ticker text NOT NULL, kind text NOT NULL CHECK(kind IN ('buy','sell_if','take_profit','trend_up')), price numeric, status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','triggered','cancelled')), created_at timestamptz NOT NULL DEFAULT now(), triggered_at timestamptz, trigger_close numeric, decision_id uuid REFERENCES public.ticker_theses(id));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.price_alerts TO authenticated;
GRANT ALL ON public.price_alerts TO service_role;
ALTER TABLE public.price_alerts ENABLE ROW LEVEL SECURITY;
CREATE POLICY price_alerts_select ON public.price_alerts FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY price_alerts_insert ON public.price_alerts FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY price_alerts_update ON public.price_alerts FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY price_alerts_delete ON public.price_alerts FOR DELETE TO authenticated USING (user_id = (select auth.uid()));
CREATE INDEX price_alerts_owner ON public.price_alerts(user_id, created_at DESC);
CREATE INDEX price_alerts_active ON public.price_alerts(ticker) WHERE status='active';
CREATE INDEX price_alerts_decision ON public.price_alerts(decision_id);
CREATE TABLE public.trade_journal (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, ticker text NOT NULL, decision_id uuid UNIQUE REFERENCES public.ticker_theses(id), opened_at timestamptz NOT NULL DEFAULT now(), entry numeric NOT NULL, stop numeric NOT NULL, target numeric NOT NULL, shares integer NOT NULL, with_trend boolean, exit_price numeric, exited_at timestamptz, note text, CHECK(entry>stop AND stop>0 AND target>entry AND shares>0), CHECK(exit_price IS NULL OR exit_price>0), CHECK((exit_price IS NULL)=(exited_at IS NULL)));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trade_journal TO authenticated;
GRANT ALL ON public.trade_journal TO service_role;
ALTER TABLE public.trade_journal ENABLE ROW LEVEL SECURITY;
CREATE POLICY trade_journal_select ON public.trade_journal FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY trade_journal_insert ON public.trade_journal FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY trade_journal_update ON public.trade_journal FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY trade_journal_delete ON public.trade_journal FOR DELETE TO authenticated USING (user_id = (select auth.uid()));
CREATE INDEX trade_journal_owner ON public.trade_journal(user_id, opened_at DESC);
ALTER TABLE public.ticker_theses ADD COLUMN trade_with_trend boolean;
CREATE FUNCTION public.save_trade_side_effects() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.goal <> 'trade' THEN RETURN NEW; END IF;
 IF NEW.decision IN ('take','buy','watch') AND (NEW.trade_entry IS NULL OR NEW.trade_stop IS NULL OR NEW.trade_target IS NULL OR NEW.trade_stop<=0 OR NEW.trade_stop>=NEW.trade_entry OR NEW.trade_target<=NEW.trade_entry) THEN RAISE EXCEPTION 'A complete valid plan is needed to set alerts'; END IF;
 IF NEW.decision IN ('take','buy') AND (NEW.trade_shares IS NULL OR NEW.trade_shares<1) THEN RAISE EXCEPTION 'Add an account size that allows at least one share before saving Buy'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.user_id::text || ':' || NEW.ticker,0));
 UPDATE public.price_alerts SET status='cancelled' WHERE user_id=NEW.user_id AND ticker=NEW.ticker AND status='active';
 IF NEW.decision IN ('take','buy','watch') THEN
 INSERT INTO public.price_alerts(user_id,ticker,kind,price,decision_id) VALUES (NEW.user_id,NEW.ticker,'buy',NEW.trade_entry,NEW.id),(NEW.user_id,NEW.ticker,'trend_up',NULL,NEW.id);
 END IF;
 IF NEW.decision IN ('take','buy') THEN
 INSERT INTO public.price_alerts(user_id,ticker,kind,price,decision_id) VALUES (NEW.user_id,NEW.ticker,'sell_if',NEW.trade_stop,NEW.id),(NEW.user_id,NEW.ticker,'take_profit',NEW.trade_target,NEW.id);
 INSERT INTO public.trade_journal(user_id,ticker,decision_id,entry,stop,target,shares,with_trend,note) VALUES(NEW.user_id,NEW.ticker,NEW.id,NEW.trade_entry,NEW.trade_stop,NEW.trade_target,NEW.trade_shares,NEW.trade_with_trend,NEW.bull_case);
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER trade_decision_saved AFTER INSERT ON public.ticker_theses FOR EACH ROW EXECUTE FUNCTION public.save_trade_side_effects();
CREATE FUNCTION public.trigger_price_alert(p_id uuid,p_close numeric,p_at timestamptz,p_message text,p_audit jsonb) RETURNS boolean LANGUAGE plpgsql SET search_path=public AS $$
DECLARE a public.price_alerts;
BEGIN
 UPDATE public.price_alerts SET status='triggered',trigger_close=p_close,triggered_at=p_at WHERE id=p_id AND status='active' RETURNING * INTO a;
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO public.user_notifications(user_id,type,title,message,metadata) VALUES(a.user_id,'price_alert',a.ticker || ' · ' || replace(a.kind,'_',' '),p_message,jsonb_build_object('alert_id',a.id,'ticker',a.ticker,'audit',p_audit));
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.trigger_price_alert(uuid,numeric,timestamptz,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.trigger_price_alert(uuid,numeric,timestamptz,text,jsonb) TO service_role;
CREATE FUNCTION public.validate_journal_exit() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN IF NEW.exited_at IS NOT NULL AND (NEW.exited_at<NEW.opened_at::date OR NEW.exited_at::date>current_date) THEN RAISE EXCEPTION 'Exit date must be between opening and today'; END IF; RETURN NEW; END $$;
CREATE TRIGGER journal_exit_validation BEFORE INSERT OR UPDATE ON public.trade_journal FOR EACH ROW EXECUTE FUNCTION public.validate_journal_exit();