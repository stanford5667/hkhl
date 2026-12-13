CREATE OR REPLACE FUNCTION public.validate_investment_stage() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN
IF NEW.status='active' THEN NEW.status='tracking';END IF;
IF NEW.status IS NULL OR NEW.status NOT IN ('draft','tracking','closed') THEN RAISE EXCEPTION 'Invalid portfolio stage';END IF;
IF NEW.initial_capital IS NULL OR NEW.initial_capital<=0 OR NEW.horizon_years IS NULL OR NEW.horizon_years NOT IN (1,3,5,10) THEN RAISE EXCEPTION 'Invalid starting amount or horizon';END IF;
IF NEW.status='draft' AND EXISTS(SELECT 1 FROM sim_trades WHERE portfolio_id=NEW.id) THEN RAISE EXCEPTION 'A draft cannot contain paper trades';END IF;
RETURN NEW;END $$;
CREATE TRIGGER validate_investment_stage BEFORE INSERT OR UPDATE ON public.sim_portfolios FOR EACH ROW EXECUTE FUNCTION public.validate_investment_stage();
CREATE OR REPLACE FUNCTION public.validate_draft_trade() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN
IF EXISTS(SELECT 1 FROM sim_portfolios WHERE id=NEW.portfolio_id AND status='draft') THEN RAISE EXCEPTION 'Start tracking before placing paper trades';END IF;RETURN NEW;END $$;
CREATE TRIGGER validate_draft_trade BEFORE INSERT ON public.sim_trades FOR EACH ROW EXECUTE FUNCTION public.validate_draft_trade();
CREATE OR REPLACE FUNCTION public.begin_investment_tracking() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN
IF TG_OP='UPDATE' AND OLD.status='draft' AND NEW.status='tracking' AND NEW.tracking_started_at IS NULL THEN NEW.tracking_started_at=now();END IF;RETURN NEW;END $$;
CREATE TRIGGER begin_investment_tracking BEFORE UPDATE ON public.sim_portfolios FOR EACH ROW EXECUTE FUNCTION public.begin_investment_tracking();