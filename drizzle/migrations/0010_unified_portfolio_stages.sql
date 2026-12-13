ALTER TABLE public.sim_portfolios ADD COLUMN IF NOT EXISTS source_allocations jsonb, ADD COLUMN IF NOT EXISTS horizon_years integer DEFAULT 5, ADD COLUMN IF NOT EXISTS created_from text DEFAULT 'custom', ADD COLUMN IF NOT EXISTS tracking_started_at timestamptz;
UPDATE public.sim_portfolios SET status='tracking',tracking_started_at=created_at WHERE status='active';
ALTER TABLE public.sim_portfolios ALTER COLUMN status SET DEFAULT 'tracking';
UPDATE public.sim_portfolios SET source_allocations=strategy_config->'allocations' WHERE source_allocations IS NULL AND jsonb_typeof(strategy_config->'allocations')='array';
CREATE INDEX IF NOT EXISTS sim_portfolios_owner_created_idx ON public.sim_portfolios(user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS sim_trades_portfolio_executed_idx ON public.sim_trades(portfolio_id,executed_at);
CREATE OR REPLACE FUNCTION public.save_investment_portfolio(p_id uuid,p_name text,p_allocations jsonb,p_capital numeric,p_horizon integer,p_origin text,p_track boolean,p_prices jsonb DEFAULT '{}'::jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE v_id uuid; v_status text; v_cash numeric; a jsonb; v_ticker text; v_weight numeric; v_price numeric; v_qty numeric; v_sum numeric=0;
BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to save a portfolio'; END IF;
IF p_capital<=0 OR p_capital>1000000000 OR p_horizon NOT IN (1,3,5,10) OR length(trim(p_name))=0 OR length(p_name)>80 OR p_origin NOT IN ('template','quiz','custom') OR jsonb_typeof(p_allocations)<>'array' OR jsonb_array_length(p_allocations)=0 OR jsonb_array_length(p_allocations)>30 THEN RAISE EXCEPTION 'Invalid portfolio settings'; END IF;
FOR a IN SELECT value FROM jsonb_array_elements(p_allocations) LOOP
v_ticker=a->>'ticker';v_weight=(a->>'weight')::numeric;
IF v_ticker IS NULL OR v_ticker!~'^[A-Z0-9.:-]{1,20}$' OR v_weight IS NULL OR v_weight<=0 OR v_weight>100 THEN RAISE EXCEPTION 'Invalid allocation'; END IF;v_sum=v_sum+v_weight;
END LOOP;
IF abs(v_sum-100)>0.01 OR (SELECT count(DISTINCT value->>'ticker') FROM jsonb_array_elements(p_allocations))<>jsonb_array_length(p_allocations) THEN RAISE EXCEPTION 'Allocate exactly 100 percent without duplicate tickers'; END IF;
IF p_id IS NOT NULL THEN SELECT id,status INTO v_id,v_status FROM sim_portfolios WHERE id=p_id AND user_id=auth.uid() FOR UPDATE;IF v_id IS NULL THEN RAISE EXCEPTION 'Portfolio not found';END IF;
UPDATE sim_portfolios SET name=trim(p_name),source_allocations=p_allocations,horizon_years=p_horizon,created_from=p_origin,backtest_results=NULL WHERE id=v_id;
ELSE INSERT INTO sim_portfolios(user_id,name,initial_capital,cash_balance,status,source_allocations,horizon_years,created_from) VALUES(auth.uid(),trim(p_name),p_capital,p_capital,'draft',p_allocations,p_horizon,p_origin) RETURNING id,status INTO v_id,v_status;END IF;
IF v_status='draft' THEN UPDATE sim_portfolios SET initial_capital=p_capital,cash_balance=p_capital WHERE id=v_id;END IF;
IF p_track AND v_status='draft' THEN
IF EXISTS(SELECT 1 FROM sim_trades WHERE portfolio_id=v_id) THEN RAISE EXCEPTION 'Draft already has trades';END IF;
v_cash=p_capital;
FOR a IN SELECT value FROM jsonb_array_elements(p_allocations) LOOP
v_ticker=a->>'ticker';v_weight=(a->>'weight')::numeric;v_price=(p_prices->>v_ticker)::numeric;
IF v_price IS NULL OR v_price<=0 THEN RAISE EXCEPTION 'No current price for %',v_ticker;END IF;
v_qty=floor(p_capital*v_weight/100/v_price);
IF v_qty>0 THEN INSERT INTO sim_trades(portfolio_id,ticker,instrument_type,action,quantity,price_at_execution,total_cost,contract_multiplier) VALUES(v_id,v_ticker,'stock','buy',v_qty,v_price,v_qty*v_price,1);v_cash=v_cash-v_qty*v_price;END IF;
END LOOP;
IF NOT EXISTS(SELECT 1 FROM sim_trades WHERE portfolio_id=v_id) THEN RAISE EXCEPTION 'Starting amount cannot buy one share';END IF;
UPDATE sim_portfolios SET status='tracking',cash_balance=v_cash,tracking_started_at=now() WHERE id=v_id;
END IF;
RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.save_investment_portfolio(uuid,text,jsonb,numeric,integer,text,boolean,jsonb) FROM public,anon;GRANT EXECUTE ON FUNCTION public.save_investment_portfolio(uuid,text,jsonb,numeric,integer,text,boolean,jsonb) TO authenticated;
CREATE OR REPLACE FUNCTION public.add_portfolio_option(p_id uuid,p_ticker text,p_type text,p_strike numeric,p_expiry date,p_price numeric,p_quantity integer,p_income boolean DEFAULT false) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE v_cash numeric;v_status text;v_shares numeric;v_cost numeric;v_id uuid;
BEGIN
SELECT cash_balance,status INTO v_cash,v_status FROM sim_portfolios WHERE id=p_id AND user_id=auth.uid() FOR UPDATE;
IF v_status IS DISTINCT FROM 'tracking' THEN RAISE EXCEPTION 'Start tracking before adding an option';END IF;
IF p_type NOT IN ('call','put') OR p_price<=0 OR p_strike<=0 OR p_quantity<=0 OR p_quantity>10000 OR p_expiry<current_date OR p_ticker!~'^[A-Z0-9.:-]{1,20}$' THEN RAISE EXCEPTION 'Invalid option';END IF;
v_cost=p_price*p_quantity*100;
IF p_income THEN
IF p_type<>'call' THEN RAISE EXCEPTION 'Income requires a covered call';END IF;
SELECT coalesce(sum(CASE WHEN action='buy' THEN quantity ELSE -quantity END),0) INTO v_shares FROM sim_trades WHERE portfolio_id=p_id AND ticker=p_ticker AND instrument_type='stock';
v_shares=v_shares-100*(SELECT greatest(0,coalesce(sum(CASE WHEN action='sell' THEN quantity ELSE -quantity END),0)) FROM sim_trades WHERE portfolio_id=p_id AND ticker=p_ticker AND instrument_type='option' AND option_type='call' AND expiration_date>=current_date);
IF v_shares<p_quantity*100 THEN RAISE EXCEPTION 'Not enough uncovered shares for this call';END IF;
ELSE IF v_cost>v_cash THEN RAISE EXCEPTION 'Not enough paper cash';END IF;END IF;
INSERT INTO sim_trades(portfolio_id,ticker,instrument_type,action,quantity,price_at_execution,total_cost,option_type,strike_price,expiration_date,contract_multiplier) VALUES(p_id,p_ticker,'option',CASE WHEN p_income THEN 'sell' ELSE 'buy' END,p_quantity,p_price,v_cost,p_type,p_strike,p_expiry,100) RETURNING id INTO v_id;
UPDATE sim_portfolios SET cash_balance=v_cash+CASE WHEN p_income THEN v_cost ELSE -v_cost END WHERE id=p_id;
RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.add_portfolio_option(uuid,text,text,numeric,date,numeric,integer,boolean) FROM public,anon;GRANT EXECUTE ON FUNCTION public.add_portfolio_option(uuid,text,text,numeric,date,numeric,integer,boolean) TO authenticated;