CREATE OR REPLACE FUNCTION public.save_investment_portfolio(p_id uuid,p_name text,p_allocations jsonb,p_capital numeric,p_horizon integer,p_origin text,p_track boolean,p_prices jsonb DEFAULT '{}'::jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE v_id uuid; v_status text; v_cash numeric; a jsonb; v_ticker text; v_weight numeric; v_price numeric; v_qty numeric; v_sum numeric=0;
BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to save a portfolio'; END IF;
IF p_capital IS NULL OR p_capital<=0 OR p_capital>1000000000 OR p_horizon IS NULL OR p_horizon NOT IN (1,3,5,10) OR p_name IS NULL OR length(trim(p_name))=0 OR length(p_name)>80 OR p_origin IS NULL OR p_origin NOT IN ('template','quiz','custom') OR p_allocations IS NULL OR jsonb_typeof(p_allocations)<>'array' OR jsonb_array_length(p_allocations)=0 OR jsonb_array_length(p_allocations)>30 THEN RAISE EXCEPTION 'Invalid portfolio settings'; END IF;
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
UPDATE sim_portfolios SET status='tracking',tracking_started_at=now() WHERE id=v_id;
v_cash=p_capital;
FOR a IN SELECT value FROM jsonb_array_elements(p_allocations) LOOP
v_ticker=a->>'ticker';v_weight=(a->>'weight')::numeric;v_price=(p_prices->>v_ticker)::numeric;
IF v_price IS NULL OR v_price<=0 THEN RAISE EXCEPTION 'No current price for %',v_ticker;END IF;
v_qty=floor(p_capital*v_weight/100/v_price);
IF v_qty>0 THEN INSERT INTO sim_trades(portfolio_id,ticker,instrument_type,action,quantity,price_at_execution,total_cost,contract_multiplier) VALUES(v_id,v_ticker,'stock','buy',v_qty,v_price,v_qty*v_price,1);v_cash=v_cash-v_qty*v_price;END IF;
END LOOP;
IF NOT EXISTS(SELECT 1 FROM sim_trades WHERE portfolio_id=v_id) THEN RAISE EXCEPTION 'Starting amount cannot buy one share';END IF;
UPDATE sim_portfolios SET cash_balance=v_cash WHERE id=v_id;
END IF;
RETURN v_id;
END $$;